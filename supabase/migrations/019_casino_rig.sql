-- =====================================================================
--  019 — Admin: „szerencse” beállítás játékosonként a kaszinóban
--  Egy kiválasztott játékos MINDIG NYER vagy MINDIG VESZÍT (minden játékban).
--  Előfeltétel: 003, 005, 007, 010, 018 már lefutott.
--
--  Hogyan működik:
--   • Egylépéses játékok (plinkó, rulett, kerék, pilóta, nyerőgépek) és a
--     blackjack/aknamező/csirke lépései: a szerver a kört addig sorsolja újra
--     (legfeljebb 300-szor), amíg a kívánt eredmény ki nem jön. A sikertelen
--     próbálkozások teljesen visszagörgetődnek, nyomuk sem marad.
--   • Crash: nyerésnél nem robban fel (kiszállhat, amikor akar), vesztésnél
--     a kiszállás pillanatában robban.
--   • Tőzsde: nyerésnél az árfolyam a nullszaldó fölött, vesztésnél alatta mozog.
--
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

create table if not exists public.casino_rig (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  mode text not null check (mode in ('win', 'lose')),
  set_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.casino_rig enable row level security;
revoke all on public.casino_rig from anon, authenticated;

-- a bejelentkezett játékos beállítása (null = normál játék)
create or replace function public.casino_rig_mode()
returns text language sql stable security definer set search_path = public as $$
  select mode from public.casino_rig where user_id = auth.uid();
$$;

-- megfelel-e az eredmény a beállításnak?
--  kész kör: nyerés = kifizetés > tét, vesztés = kifizetés < tét
--  folyamatban lévő kör: nyerésnél jó; vesztésnél csak ha p_strict = false
create or replace function public.casino_rig_ok(r jsonb, p_bet bigint, p_mode text, p_strict boolean)
returns boolean language sql immutable as $$
  select case
    when coalesce((r->>'done')::boolean, true) then
      case p_mode when 'win' then coalesce((r->>'payout')::bigint, 0) > coalesce((r->>'bet')::bigint, p_bet)
                  else coalesce((r->>'payout')::bigint, 0) < coalesce((r->>'bet')::bigint, p_bet) end
    else p_mode = 'win' or not p_strict
  end;
$$;

-- a játék lefuttatása (újrasorsolással, ha a játékos be van állítva)
create or replace function public.casino_rig_exec(p_call text, p_bet bigint, p_strict boolean default false, p_pre text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m text := casino_rig_mode(); r jsonb; i int;
begin
  if m is null then execute 'select ' || p_call into r; return r; end if;
  for i in 1 .. 300 loop
    begin
      if p_pre is not null then execute p_pre; end if;
      execute 'select ' || p_call into r;
      if i = 300 or casino_rig_ok(r, p_bet, m, p_strict) then return r; end if;
      raise exception 'rig' using errcode = 'RG001';
    exception when sqlstate 'RG001' then null;  -- visszagörgetés, új próbálkozás
    end;
  end loop;
  return r;
end $$;

-- ---------- az eredeti játékfüggvények átnevezése *_raw névre ----------
do $$
declare f text; raw text;
begin
  foreach f in array array[
    'casino_plinko(bigint,integer,text)', 'casino_roulette(jsonb)', 'casino_wheel(jsonb)', 'casino_avia(bigint,integer)',
    'casino_slot(bigint)', 'casino_heist(bigint)', 'casino_bj_start(bigint)', 'casino_bj_action(uuid,text)',
    'casino_mines_pick(uuid,integer)', 'casino_chicken_step(uuid)', 'casino_crash_start(bigint,numeric)',
    'casino_crash_cashout(uuid)', 'casino_stocks_start(bigint,integer)'] loop
    raw := replace(f, '(', '_raw(');
    if to_regprocedure('public.' || raw) is null then
      execute format('alter function public.%s rename to %I', f, split_part(f, '(', 1) || '_raw');
    end if;
    execute format('revoke all on function public.%s from public, anon, authenticated', raw);
  end loop;
end $$;

-- ---------- új (beállítást figyelő) játékfüggvények, ugyanazzal a névvel ----------
create or replace function public.casino_plinko(p_bet bigint, p_rows int, p_risk text)
returns jsonb language sql security definer set search_path = public as $$
  select casino_rig_exec(format('casino_plinko_raw(%L::bigint, %L::int, %L::text)', p_bet, p_rows, p_risk), p_bet);
$$;
create or replace function public.casino_roulette(p_bets jsonb)
returns jsonb language sql security definer set search_path = public as $$
  select casino_rig_exec(format('casino_roulette_raw(%L::jsonb)', p_bets), null);
$$;
create or replace function public.casino_wheel(p_bets jsonb)
returns jsonb language sql security definer set search_path = public as $$
  select casino_rig_exec(format('casino_wheel_raw(%L::jsonb)', p_bets), null);
$$;
create or replace function public.casino_avia(p_bet bigint, p_speed int)
returns jsonb language sql security definer set search_path = public as $$
  select casino_rig_exec(format('casino_avia_raw(%L::bigint, %L::int)', p_bet, p_speed), p_bet);
$$;
create or replace function public.casino_slot(p_bet bigint)
returns jsonb language sql security definer set search_path = public as $$
  select casino_rig_exec(format('casino_slot_raw(%L::bigint)', p_bet), p_bet);
$$;
create or replace function public.casino_heist(p_bet bigint)
returns jsonb language sql security definer set search_path = public as $$
  select casino_rig_exec(format('casino_heist_raw(%L::bigint)', p_bet), p_bet);
$$;

-- blackjack: indulás újrasorsolva; lépés előtt az osztó rejtett lapja és a pakli újrakeverve
create or replace function public.casino_bj_start(p_bet bigint)
returns jsonb language sql security definer set search_path = public as $$
  select casino_rig_exec(format('casino_bj_start_raw(%L::bigint)', p_bet), p_bet);
$$;
create or replace function public.casino_bj_action(p_id uuid, p_action text)
returns jsonb language sql security definer set search_path = public as $$
  select casino_rig_exec(format('casino_bj_action_raw(%L::uuid, %L::text)', p_id, p_action), null, false,
    format($q$update casino_live set state = state || (
        select jsonb_build_object('dealer', jsonb_build_array(casino_live.state->'dealer'->0, a[1]), 'deck', to_jsonb(a[2:]))
          from (select array_agg(c order by casino_rand()) a from (
            select jsonb_array_elements_text(casino_live.state->'deck') c
            union all select casino_live.state->'dealer'->>1) s) t)
      where id = %L::uuid and user_id = auth.uid() and game = 'blackjack' and not done$q$, p_id));
$$;

-- aknamező: felfedés előtt az aknák a még fel nem fedett mezők közt újrasorsolva
create or replace function public.casino_mines_pick(p_id uuid, p_cell int)
returns jsonb language sql security definer set search_path = public as $$
  select casino_rig_exec(format('casino_mines_pick_raw(%L::uuid, %L::int)', p_id, p_cell), null, true,
    format($q$update casino_live set state = jsonb_set(state, '{mines}', coalesce((select jsonb_agg(i) from (
        select i from generate_series(0, 24) i where not (casino_live.state->'picks' @> to_jsonb(i))
        order by casino_rand() limit (casino_live.state->>'n')::int) t), '[]'::jsonb))
      where id = %L::uuid and user_id = auth.uid() and game = 'mines' and not done$q$, p_id));
$$;

create or replace function public.casino_chicken_step(p_id uuid)
returns jsonb language sql security definer set search_path = public as $$
  select casino_rig_exec(format('casino_chicken_step_raw(%L::uuid)', p_id), null, true);
$$;

-- crash: nyerésnél nem robban (max 1000×), vesztésnél a kiszálláskor robban
create or replace function public.casino_crash_start(p_bet bigint, p_auto numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m text := casino_rig_mode(); r jsonb; c numeric;
begin
  r := casino_crash_start_raw(p_bet, p_auto);
  if m = 'win' then c := 1000;
  elsif m = 'lose' then
    c := floor((1 + casino_rand() * 1.5) * 100) / 100;
    if p_auto is not null then c := least(c, p_auto - 0.01); end if;
    c := greatest(1, c);
  end if;
  if c is not null then
    update casino_live set state = state || jsonb_build_object('crash', c) where id = (r->>'id')::uuid;
  end if;
  return r;
end $$;

create or replace function public.casino_crash_cashout(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if casino_rig_mode() = 'lose' then
    update casino_live set state = state || jsonb_build_object('crash',
        least((state->>'crash')::numeric, casino_crash_mult((state->>'started')::timestamptz)))
      where id = p_id and user_id = auth.uid() and game = 'crash' and not done;
  end if;
  return casino_crash_cashout_raw(p_id);
end $$;

-- tőzsde: beállított játékosnál saját árfolyam (nyerés: nullszaldó fölött, vesztés: alatta)
create or replace function public.casino_stocks_start(p_bet bigint, p_vol int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m text := casino_rig_mode(); r jsonb; sig numeric; p numeric := 1; path numeric[] := array[1]; i int; z numeric;
begin
  r := casino_stocks_start_raw(p_bet, p_vol);
  if m is null then return r; end if;
  sig := case p_vol when 1 then 0.012 when 2 then 0.028 else 0.05 end;
  for i in 1 .. 300 loop
    if p > 0 then
      z := sqrt(-2 * ln(1 - casino_rand())) * cos(2 * pi() * casino_rand());
      if m = 'win' then
        p := p * exp(sig * z + sig * 0.3);
        if p < 1.04 then p := 1.04 + (1.04 - p) * 0.5; end if;
      else
        p := p * exp(sig * z - sig * 0.3);
        if p > 0.98 then p := 0.98 - (p - 0.98) * 0.5; end if;
        if p < 0.02 then p := 0; end if;
      end if;
      p := least(p, 250);
    end if;
    path := path || round(p, 4);
  end loop;
  update casino_live set state = jsonb_set(state, '{path}', to_jsonb(path)) where id = (r->>'id')::uuid;
  return r;
end $$;

revoke all on function public.casino_rig_mode(), public.casino_rig_ok(jsonb, bigint, text, boolean),
  public.casino_rig_exec(text, bigint, boolean, text) from public, anon, authenticated;
revoke all on function
  public.casino_plinko(bigint, int, text), public.casino_roulette(jsonb), public.casino_wheel(jsonb), public.casino_avia(bigint, int),
  public.casino_slot(bigint), public.casino_heist(bigint), public.casino_bj_start(bigint), public.casino_bj_action(uuid, text),
  public.casino_mines_pick(uuid, int), public.casino_chicken_step(uuid), public.casino_crash_start(bigint, numeric),
  public.casino_crash_cashout(uuid), public.casino_stocks_start(bigint, int)
from public, anon;
grant execute on function
  public.casino_plinko(bigint, int, text), public.casino_roulette(jsonb), public.casino_wheel(jsonb), public.casino_avia(bigint, int),
  public.casino_slot(bigint), public.casino_heist(bigint), public.casino_bj_start(bigint), public.casino_bj_action(uuid, text),
  public.casino_mines_pick(uuid, int), public.casino_chicken_step(uuid), public.casino_crash_start(bigint, numeric),
  public.casino_crash_cashout(uuid), public.casino_stocks_start(bigint, int)
to authenticated;

-- ---------- admin ----------
create or replace function public.admin_casino_rigs()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return coalesce((select jsonb_object_agg(user_id, mode) from public.casino_rig), '{}'::jsonb);
end $$;

-- p_mode: 'win' = mindig nyer, 'lose' = mindig veszít, null/'' = normál játék
create or replace function public.admin_casino_rig(p_user uuid, p_mode text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uname text;
begin
  perform public.require_admin();
  select username into uname from public.profiles where id = p_user;
  if uname is null then raise exception 'Nincs ilyen felhasználó.'; end if;
  if nullif(p_mode, '') is null then
    delete from public.casino_rig where user_id = p_user;
  elsif p_mode in ('win', 'lose') then
    insert into public.casino_rig (user_id, mode, set_by) values (p_user, p_mode, auth.uid())
      on conflict (user_id) do update set mode = excluded.mode, set_by = excluded.set_by, updated_at = now();
  else raise exception 'Érvénytelen beállítás.'; end if;
  perform public.admin_note('szerencse', uname || ': ' || case p_mode when 'win' then 'mindig nyer' when 'lose' then 'mindig veszít' else 'normál' end);
  return jsonb_build_object('user', p_user, 'mode', nullif(p_mode, ''));
end $$;

revoke all on function public.admin_casino_rigs(), public.admin_casino_rig(uuid, text) from public, anon;
grant execute on function public.admin_casino_rigs(), public.admin_casino_rig(uuid, text) to authenticated;

select 'ok' as eredmeny, (select count(*) from pg_proc where proname like 'casino\_%\_raw') as atnevezett_jatekok;
