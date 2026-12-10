-- =====================================================================
--  012 — Szintrendszer: 100 szint, XP a kaszinós nyereményekből
--
--  XP-t csak valódi játék nyereménye ad (plinko, rulett, kerék, crash,
--  pilóta, blackjack), és csak akkor, ha a kifizetés nagyobb a tétnél.
--  XP = 10 × √(nyereség), 10× vagy nagyobb szorzónál dupla.
--  Szintlépéshez szükséges XP: 150 × szint^1,5 (egyre több kell).
--  Minden szintlépés coint ad, minden 10. szint nagy bónuszt.
--
--  A profiles.xp és profiles.level oszlopot a felhasználó nem írhatja
--  (008 óta csak a felsorolt oszlopokat frissítheti), csak ez a trigger.
--
--  Előfeltétel: 005, 008, 010 már lefutott.
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

alter table public.profiles add column if not exists xp    bigint not null default 0;
alter table public.profiles add column if not exists level int    not null default 1;

create table if not exists public.level_events (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  level      int not null,
  reward     bigint not null default 0,
  seen       boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists level_events_user_idx on public.level_events (user_id) where not seen;
alter table public.level_events enable row level security;
revoke all on public.level_events from anon, authenticated;

-- ---------- Képletek ----------
-- Ennyi XP kell, hogy az l. szintről az l+1.-re lépj
create or replace function public.level_need(l int)
returns bigint language sql immutable as $$
  select (round(150 * power(greatest(l, 1), 1.5) / 10) * 10)::bigint;
$$;

-- Ennyi XP jár egy körért
create or replace function public.level_xp_for(p_bet bigint, p_payout bigint)
returns bigint language sql immutable as $$
  select case when p_payout <= p_bet then 0
    else ceil(10 * sqrt((p_payout - p_bet)::numeric) * case when p_bet > 0 and p_payout >= p_bet * 10 then 2 else 1 end)::bigint end;
$$;

-- Ennyi coin jár az l. szint eléréséért
create or replace function public.level_reward(l int)
returns bigint language sql immutable as $$
  select (l * 500 + case when l = 100 then 1000000 when l % 10 = 0 then l * 5000 else 0 end)::bigint;
$$;

-- Összes XP-ből: szint, az aktuális szinten gyűjtött XP, és amennyi a következőhöz kell
create or replace function public.level_of(p_xp bigint)
returns table (lvl int, into_lvl bigint, need bigint) language plpgsql immutable as $$
declare l int := 1; rest bigint := greatest(p_xp, 0);
begin
  while l < 100 and rest >= level_need(l) loop
    rest := rest - level_need(l); l := l + 1;
  end loop;
  lvl := l; into_lvl := rest; need := case when l >= 100 then 0 else level_need(l) end;
  return next;
end $$;

-- ---------- XP jóváírás minden lezárt kör után ----------
create or replace function public.level_on_round()
returns trigger language plpgsql security definer set search_path = public as $$
declare gain bigint; old_lvl int; new_xp bigint; new_lvl int; l int; total bigint := 0;
begin
  gain := level_xp_for(new.bet, new.payout);
  if gain <= 0 then return new; end if;
  select level, xp + gain into old_lvl, new_xp from profiles where id = new.user_id for update;
  if not found then return new; end if;
  select lvl into new_lvl from level_of(new_xp);
  update profiles set xp = new_xp, level = new_lvl where id = new.user_id;
  if new_lvl > old_lvl then
    for l in old_lvl + 1 .. new_lvl loop
      insert into level_events (user_id, level, reward) values (new.user_id, l, level_reward(l));
      total := total + level_reward(l);
    end loop;
    update casino_wallets set balance = balance + total, updated_at = now() where user_id = new.user_id;
    insert into casino_rounds (user_id, game, bet, payout, detail)
      values (new.user_id, 'levelup', 0, total, jsonb_build_object('from', old_lvl, 'to', new_lvl));
  end if;
  return new;
end $$;

drop trigger if exists casino_rounds_level on public.casino_rounds;
create trigger casino_rounds_level after insert on public.casino_rounds
  for each row when (new.game in ('plinko','roulette','wheel','crash','avia','blackjack') and new.payout > new.bet)
  execute function public.level_on_round();

-- ---------- Lekérdezések ----------
-- Saját szint + a még meg nem mutatott szintlépések (ezeket látottnak jelöli)
create or replace function public.level_pending()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); p public.profiles; lv record; ev jsonb; bal bigint;
begin
  if uid is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  select * into p from profiles where id = uid;
  select * into lv from level_of(p.xp);
  with s as (
    update level_events set seen = true where user_id = uid and not seen returning level, reward
  ) select coalesce(jsonb_agg(jsonb_build_object('level', level, 'reward', reward) order by level), '[]'::jsonb) into ev from s;
  select balance into bal from casino_wallets where user_id = uid;
  return jsonb_build_object('xp', p.xp, 'level', lv.lvl, 'into', lv.into_lvl, 'need', lv.need,
    'next_reward', case when lv.lvl >= 100 then 0 else level_reward(lv.lvl + 1) end,
    'events', ev, 'balance', bal);
end $$;

-- Szint-ranglista
create or replace function public.level_top()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(t), '[]'::jsonb) from (
    select id, username, display_name, color, level, xp from profiles
     where xp > 0 order by xp desc limit 10) t;
$$;

revoke all on function public.level_on_round() from public, anon, authenticated;
revoke all on function public.level_pending(), public.level_top() from public, anon;
grant execute on function public.level_pending(), public.level_top(),
  public.level_need(int), public.level_reward(int) to authenticated;

-- ---------- Visszamenőleges XP a korábbi nyereményekért (csak egyszer) ----------
do $$
declare r record; lv int; l int; total bigint;
begin
  for r in
    select c.user_id, sum(level_xp_for(c.bet, c.payout))::bigint as gx
      from casino_rounds c join profiles p on p.id = c.user_id
     where c.game in ('plinko','roulette','wheel','crash','avia','blackjack') and c.payout > c.bet
       and p.xp = 0 and not exists (select 1 from level_events e where e.user_id = c.user_id)
     group by c.user_id
  loop
    select lvl into lv from level_of(r.gx);
    update profiles set xp = r.gx, level = lv where id = r.user_id;
    total := 0;
    for l in 2 .. lv loop
      insert into level_events (user_id, level, reward) values (r.user_id, l, level_reward(l));
      total := total + level_reward(l);
    end loop;
    if total > 0 then
      update casino_wallets set balance = balance + total, updated_at = now() where user_id = r.user_id;
      insert into casino_rounds (user_id, game, bet, payout, detail)
        values (r.user_id, 'levelup', 0, total, jsonb_build_object('from', 1, 'to', lv));
    end if;
  end loop;
end $$;

select 'ok' as eredmeny,
  (select count(*) from public.profiles where xp > 0) as xp_s_jatekos,
  (select max(level) from public.profiles) as legmagasabb_szint;
