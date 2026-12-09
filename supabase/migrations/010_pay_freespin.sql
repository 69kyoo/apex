-- =====================================================================
--  010 — Coin utalás, korlátlan tét, ingyen pörgetések
--
--  1) Utalás: bárki küldhet coint egy másik felhasználónak (casino_pay).
--     A címzett a következő belépéskor értesítést kap (casino_inbox).
--  2) A kaszinóban nincs többé felső tétkorlát (eddig 1 000 000 coin volt),
--     és a rulettnél sincs korlátozva, hány zsetont teszel le egyszerre.
--  3) Ingyen pörgetés: óránként, naponta és hetente egy-egy szerencsekerék.
--     Minél ritkább, annál nagyobbat fizet, de mind jóval kevesebbet,
--     mint a valódi játékok.
--
--  Előfeltétel: 005_casino.sql már lefutott.
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

-- ---------- Új oszlopok a tárcában ----------
alter table public.casino_wallets add column if not exists fs_hourly   timestamptz;
alter table public.casino_wallets add column if not exists fs_daily    timestamptz;
alter table public.casino_wallets add column if not exists fs_weekly   timestamptz;
alter table public.casino_wallets add column if not exists pay_seen_at timestamptz;

-- ---------- Utalások ----------
create table if not exists public.casino_transfers (
  id          bigint generated always as identity primary key,
  from_user   uuid references public.profiles(id) on delete set null,
  to_user     uuid references public.profiles(id) on delete set null,
  amount      bigint not null check (amount > 0),
  note        text,
  created_at  timestamptz not null default now()
);
create index if not exists casino_transfers_to_idx   on public.casino_transfers (to_user, created_at desc);
create index if not exists casino_transfers_from_idx on public.casino_transfers (from_user, created_at desc);
alter table public.casino_transfers enable row level security;
revoke all on public.casino_transfers from anon, authenticated;

-- =====================================================================
--  TÉTKORLÁT LEVÉVE
-- =====================================================================
create or replace function public.casino_take(p_bet bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets;
begin
  if p_bet is null or p_bet < 1 then raise exception 'A tét legalább 1 coin.'; end if;
  w := casino_wallet_lock();
  if w.balance < p_bet then raise exception 'Nincs elég coinod ehhez a téthez.'; end if;
  update casino_wallets set balance = balance - p_bet, wagered = wagered + p_bet, updated_at = now()
    where user_id = w.user_id returning balance into w.balance;
  return w.balance;
end $$;
revoke all on function public.casino_take(bigint) from public, anon, authenticated;

-- Rulett: ugyanaz, mint a 005-ben, csak nincs „legfeljebb 40 tét” korlát
create or replace function public.casino_roulette(p_bets jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  reds int[] := array[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
  n int; b jsonb; t text; v int; amt bigint; total bigint := 0; pay bigint := 0; k int; win boolean;
  wins jsonb := '[]'; bal bigint;
begin
  if jsonb_typeof(p_bets) <> 'array' or jsonb_array_length(p_bets) = 0 then raise exception 'Tegyél fel legalább egy tétet.'; end if;
  for b in select * from jsonb_array_elements(p_bets) loop
    amt := (b->>'amount')::bigint;
    if amt is null or amt < 1 then raise exception 'Hibás tét.'; end if;
    t := b->>'type'; v := (b->>'value')::int;
    if t not in ('straight','red','black','even','odd','low','high','dozen','column') then raise exception 'Ismeretlen téttípus: %', t; end if;
    if t = 'straight' and (v is null or v < 0 or v > 36) then raise exception 'Hibás szám.'; end if;
    if t in ('dozen','column') and (v is null or v < 1 or v > 3) then raise exception 'Hibás tucat/oszlop.'; end if;
    total := total + amt;
  end loop;
  perform casino_take(total);
  n := casino_int(0, 36);
  for b in select * from jsonb_array_elements(p_bets) loop
    amt := (b->>'amount')::bigint; t := b->>'type'; v := (b->>'value')::int;
    win := case t
      when 'straight' then n = v
      when 'red'   then n = any(reds)
      when 'black' then n > 0 and not (n = any(reds))
      when 'even'  then n > 0 and n % 2 = 0
      when 'odd'   then n % 2 = 1
      when 'low'   then n between 1 and 18
      when 'high'  then n between 19 and 36
      when 'dozen' then n > 0 and (n - 1) / 12 + 1 = v
      when 'column' then n > 0 and (n - 1) % 3 + 1 = v
    end;
    if win then
      k := case when t = 'straight' then 36 when t in ('dozen','column') then 3 else 2 end;
      pay := pay + amt * k;
      wins := wins || jsonb_build_object('type', t, 'value', v, 'amount', amt, 'payout', amt * k);
    end if;
  end loop;
  bal := casino_settle('roulette', total, pay, jsonb_build_object('number', n));
  return jsonb_build_object('balance', bal, 'number', n, 'payout', pay, 'bet', total, 'wins', wins);
end $$;

-- =====================================================================
--  UTALÁS
-- =====================================================================
create or replace function public.casino_pay(p_to uuid, p_amount bigint, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); bal bigint; to_name text; note text := nullif(left(btrim(coalesce(p_note, '')), 80), '');
begin
  if uid is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  if p_to is null then raise exception 'Válaszd ki, kinek küldöd.'; end if;
  if p_to = uid then raise exception 'Saját magadnak nem küldhetsz coint.'; end if;
  if p_amount is null or p_amount < 1 then raise exception 'Legalább 1 coint küldj.'; end if;
  select coalesce(display_name, username) into to_name from profiles where id = p_to;
  if not found then raise exception 'Nincs ilyen felhasználó.'; end if;

  -- mindkét tárca létezzen, és mindig azonos sorrendben zároljuk (holtpont ellen)
  insert into casino_wallets (user_id) values (uid), (p_to) on conflict (user_id) do nothing;
  perform 1 from casino_wallets where user_id in (uid, p_to) order by user_id for update;

  select balance into bal from casino_wallets where user_id = uid;
  if bal < p_amount then raise exception 'Nincs elég coinod. Egyenleg: %', bal; end if;

  update casino_wallets set balance = balance - p_amount, updated_at = now() where user_id = uid returning balance into bal;
  update casino_wallets set balance = balance + p_amount, updated_at = now() where user_id = p_to;
  insert into casino_transfers (from_user, to_user, amount, note) values (uid, p_to, p_amount, note);
  insert into casino_rounds (user_id, game, bet, payout, detail) values
    (uid,  'pay_out', p_amount, 0, jsonb_build_object('to', p_to, 'note', note)),
    (p_to, 'pay_in',  0, p_amount, jsonb_build_object('from', uid, 'note', note));
  return jsonb_build_object('balance', bal, 'amount', p_amount, 'to', to_name);
end $$;

-- Az utolsó 20 utalásom (küldött és kapott)
create or replace function public.casino_transfers_list()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(t order by t.created_at desc), '[]'::jsonb) from (
    select tr.id, tr.amount, tr.note, tr.created_at,
           case when tr.from_user = auth.uid() then 'out' else 'in' end as dir,
           case when tr.from_user = auth.uid() then tr.to_user else tr.from_user end as other_id,
           p.username as other_name, coalesce(p.color, '#5bf0e0') as other_color
      from casino_transfers tr
      left join profiles p on p.id = case when tr.from_user = auth.uid() then tr.to_user else tr.from_user end
     where tr.from_user = auth.uid() or tr.to_user = auth.uid()
     order by tr.created_at desc limit 20) t;
$$;

-- Új, még nem látott bejövő utalások (és megjelöli őket látottnak)
create or replace function public.casino_inbox()
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; res jsonb;
begin
  w := casino_wallet_lock();
  select coalesce(jsonb_agg(t order by t.created_at), '[]'::jsonb) into res from (
    select tr.amount, tr.note, tr.created_at, tr.from_user as from_id, p.username as from_name
      from casino_transfers tr left join profiles p on p.id = tr.from_user
     where tr.to_user = w.user_id and tr.created_at > coalesce(w.pay_seen_at, '-infinity'::timestamptz)
     order by tr.created_at limit 20) t;
  update casino_wallets set pay_seen_at = now() where user_id = w.user_id;
  return res;
end $$;

-- =====================================================================
--  INGYEN PÖRGETÉS
--  Mindhárom kerék ugyanazokat a súlyokat használja, csak az értékek nőnek.
--  Várható nyeremény: óránként ~80, naponta ~800, hetente ~6 800 coin.
-- =====================================================================
create or replace function public.casino_fs_config()
returns jsonb language sql immutable as $$
  select '{
    "hourly": {"secs": 3600,   "values": [20,30,50,75,100,150,250,500,1000]},
    "daily":  {"secs": 86400,  "values": [200,300,500,750,1000,1500,2500,5000,10000]},
    "weekly": {"secs": 604800, "values": [1500,2500,4000,6000,8000,12000,20000,40000,100000]},
    "weights": [24,20,18,13,10,7,5,2,1]
  }'::jsonb;
$$;

create or replace function public.casino_fs_status(w public.casino_wallets)
returns jsonb language plpgsql stable as $$
declare cfg jsonb := casino_fs_config(); k text; lst timestamptz; nxt timestamptz; res jsonb := '{}';
begin
  foreach k in array array['hourly','daily','weekly'] loop
    lst := case k when 'hourly' then w.fs_hourly when 'daily' then w.fs_daily else w.fs_weekly end;
    nxt := lst + make_interval(secs => (cfg->k->>'secs')::int);
    res := res || jsonb_build_object(k, jsonb_build_object(
      'ready', lst is null or nxt <= now(),
      'next', case when lst is null or nxt <= now() then null else nxt end,
      'values', cfg->k->'values', 'weights', cfg->'weights'));
  end loop;
  return res;
end $$;

create or replace function public.casino_freespin(p_kind text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; cfg jsonb := casino_fs_config(); vals jsonb; wts jsonb;
  lst timestamptz; cd int; total numeric := 0; r numeric; i int; idx int := 0; amt bigint;
begin
  if p_kind not in ('hourly','daily','weekly') then raise exception 'Ismeretlen pörgetés.'; end if;
  w := casino_wallet_lock();
  vals := cfg->p_kind->'values'; wts := cfg->'weights'; cd := (cfg->p_kind->>'secs')::int;
  lst := case p_kind when 'hourly' then w.fs_hourly when 'daily' then w.fs_daily else w.fs_weekly end;
  if lst is not null and lst + make_interval(secs => cd) > now() then
    raise exception 'Ezt a pörgetést még nem használhatod. Nézz vissza később.';
  end if;

  for i in 0..jsonb_array_length(wts) - 1 loop total := total + (wts->>i)::numeric; end loop;
  r := casino_rand() * total;
  for i in 0..jsonb_array_length(wts) - 1 loop
    r := r - (wts->>i)::numeric;
    if r < 0 then idx := i; exit; end if;
    idx := i;
  end loop;
  amt := (vals->>idx)::bigint;

  update casino_wallets set balance = balance + amt, updated_at = now(),
         fs_hourly = case when p_kind = 'hourly' then now() else fs_hourly end,
         fs_daily  = case when p_kind = 'daily'  then now() else fs_daily  end,
         fs_weekly = case when p_kind = 'weekly' then now() else fs_weekly end
   where user_id = w.user_id returning * into w;
  insert into casino_rounds (user_id, game, bet, payout, detail)
    values (w.user_id, 'freespin', 0, amt, jsonb_build_object('kind', p_kind, 'index', idx));
  return jsonb_build_object('balance', w.balance, 'amount', amt, 'index', idx, 'kind', p_kind,
                            'freespins', casino_fs_status(w));
end $$;

-- ---------- Állapot: a 005-ös casino_state + ingyen pörgetések ----------
create or replace function public.casino_state()
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; today date := (now() at time zone 'Europe/Budapest')::date; next_streak int;
begin
  w := casino_wallet_lock();
  next_streak := case when w.last_daily = today - 1 then w.streak + 1 else 1 end;
  return jsonb_build_object(
    'balance', w.balance,
    'streak', case when w.last_daily >= today - 1 then w.streak else 0 end,
    'daily_ready', w.last_daily is distinct from today,
    'daily_amount', casino_daily_amount(case when w.last_daily = today then w.streak + 1 else next_streak end),
    'next_daily', ((today + 1)::timestamp at time zone 'Europe/Budapest'),
    'won_total', w.won_total,
    'freespins', casino_fs_status(w),
    'history', coalesce((select jsonb_agg(h) from (
        select game, bet, payout, created_at from casino_rounds
         where user_id = w.user_id order by created_at desc limit 12) h), '[]'::jsonb)
  );
end $$;

-- ---------- Jogosultságok ----------
revoke all on function public.casino_fs_status(public.casino_wallets) from public, anon, authenticated;
grant execute on function
  public.casino_pay(uuid, bigint, text), public.casino_transfers_list(), public.casino_inbox(),
  public.casino_freespin(text), public.casino_fs_config()
to authenticated;
