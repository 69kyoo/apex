-- =====================================================================
--  005 — Kaszinó: coin egyenleg, napi bónusz és szerencsejátékok
--  Csak virtuális coin, valódi pénz nincs benne.
--
--  Minden sorsolás és minden egyenlegváltozás itt, az adatbázisban
--  történik (security definer függvények). A böngésző csak animálja
--  az eredményt, így a konzolból nem lehet coint csalni.
--
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

-- ---------- Táblák ----------
create table if not exists public.casino_wallets (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  balance     bigint not null default 1000 check (balance >= 0),
  streak      int    not null default 0,
  last_daily  date,
  won_total   bigint not null default 0,
  wagered     bigint not null default 0,
  updated_at  timestamptz not null default now()
);

-- Lezárt körök (előzmények, ranglista)
create table if not exists public.casino_rounds (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  game        text not null,
  bet         bigint not null,
  payout      bigint not null,
  detail      jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists casino_rounds_user_idx on public.casino_rounds (user_id, created_at desc);

-- Folyamatban lévő körök (blackjack pakli, crash pont): a böngésző soha nem látja
create table if not exists public.casino_live (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  game        text not null,
  bet         bigint not null,
  state       jsonb not null,
  created_at  timestamptz not null default now(),
  done        boolean not null default false
);
create index if not exists casino_live_user_idx on public.casino_live (user_id, game) where not done;

alter table public.casino_wallets enable row level security;
alter table public.casino_rounds  enable row level security;
alter table public.casino_live    enable row level security;
-- Nincs policy: a táblákat csak a lenti függvények érik el.
revoke all on public.casino_wallets, public.casino_rounds, public.casino_live from anon, authenticated;

-- ---------- Segédfüggvények (belső) ----------
-- Kriptográfiai véletlen szám [0, 1)
create or replace function public.casino_rand()
returns double precision language sql volatile as $$
  select ('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint / 4294967296.0;
$$;

-- Véletlen egész [lo, hi]
create or replace function public.casino_int(lo int, hi int)
returns int language sql volatile as $$
  select lo + floor(public.casino_rand() * (hi - lo + 1))::int;
$$;

-- Súlyozott választás: items és weights azonos hosszú tömbök
create or replace function public.casino_pick(items jsonb, weights numeric[])
returns jsonb language plpgsql volatile as $$
declare total numeric := 0; r numeric; i int;
begin
  for i in 1..array_length(weights, 1) loop total := total + weights[i]; end loop;
  r := public.casino_rand() * total;
  for i in 1..array_length(weights, 1) loop
    r := r - weights[i];
    if r < 0 then return items -> (i - 1); end if;
  end loop;
  return items -> (jsonb_array_length(items) - 1);
end $$;

-- A bejelentkezett felhasználó tárcája, zárolva (létrehozza, ha még nincs)
create or replace function public.casino_wallet_lock()
returns public.casino_wallets language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  insert into casino_wallets (user_id) values (uid) on conflict (user_id) do nothing;
  select * into w from casino_wallets where user_id = uid for update;
  return w;
end $$;

-- Tét levonása (ellenőrzéssel)
create or replace function public.casino_take(p_bet bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets;
begin
  if p_bet is null or p_bet < 1 then raise exception 'A tét legalább 1 coin.'; end if;
  if p_bet > 1000000 then raise exception 'A tét legfeljebb 1 000 000 coin.'; end if;
  w := casino_wallet_lock();
  if w.balance < p_bet then raise exception 'Nincs elég coinod ehhez a téthez.'; end if;
  update casino_wallets set balance = balance - p_bet, wagered = wagered + p_bet, updated_at = now()
    where user_id = w.user_id returning balance into w.balance;
  return w.balance;
end $$;

-- Nyeremény jóváírása + kör naplózása; visszaadja az új egyenleget
create or replace function public.casino_settle(p_game text, p_bet bigint, p_payout bigint, p_detail jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare b bigint;
begin
  update casino_wallets
     set balance = balance + greatest(p_payout, 0),
         won_total = won_total + greatest(p_payout - p_bet, 0),
         updated_at = now()
   where user_id = auth.uid() returning balance into b;
  insert into casino_rounds (user_id, game, bet, payout, detail) values (auth.uid(), p_game, p_bet, greatest(p_payout, 0), p_detail);
  return b;
end $$;

revoke all on function public.casino_wallet_lock(), public.casino_take(bigint),
  public.casino_settle(text, bigint, bigint, jsonb) from public, anon, authenticated;

-- =====================================================================
--  TÁRCA ÉS NAPI BÓNUSZ
-- =====================================================================
-- Napi bónusz: 1. nap 250, minden egymást követő nap +250, legfeljebb 7. nap 1750.
create or replace function public.casino_daily_amount(p_streak int)
returns int language sql immutable as $$ select 250 * least(greatest(p_streak, 1), 7); $$;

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
    'history', coalesce((select jsonb_agg(h) from (
        select game, bet, payout, created_at from casino_rounds
         where user_id = w.user_id order by created_at desc limit 12) h), '[]'::jsonb)
  );
end $$;

create or replace function public.casino_daily()
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; today date := (now() at time zone 'Europe/Budapest')::date; s int; amt int;
begin
  w := casino_wallet_lock();
  if w.last_daily = today then raise exception 'A mai bónuszt már felvetted. Holnap újra jöhetsz.'; end if;
  s := case when w.last_daily = today - 1 then w.streak + 1 else 1 end;
  amt := casino_daily_amount(s);
  update casino_wallets set balance = balance + amt, streak = s, last_daily = today, updated_at = now()
   where user_id = w.user_id returning balance into w.balance;
  insert into casino_rounds (user_id, game, bet, payout, detail) values (w.user_id, 'daily', 0, amt, jsonb_build_object('streak', s));
  return jsonb_build_object('balance', w.balance, 'amount', amt, 'streak', s);
end $$;

-- Ranglista: legtöbb coin
create or replace function public.casino_top()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(t), '[]'::jsonb) from (
    select p.username, p.color, w.balance, w.won_total
      from casino_wallets w join profiles p on p.id = w.user_id
     order by w.balance desc limit 10) t;
$$;

-- =====================================================================
--  PLINKO
-- =====================================================================
create or replace function public.casino_plinko_table(p_rows int, p_risk text)
returns numeric[] language sql immutable as $$
  select case p_rows::text || p_risk
    when '8low'   then array[5.6,2.1,1.1,1,0.5,1,1.1,2.1,5.6]
    when '8mid'   then array[13,3,1.3,0.7,0.4,0.7,1.3,3,13]
    when '8high'  then array[29,4,1.5,0.3,0.2,0.3,1.5,4,29]
    when '12low'  then array[10,3,1.6,1.4,1.1,1,0.5,1,1.1,1.4,1.6,3,10]
    when '12mid'  then array[33,11,4,2,1.1,0.6,0.3,0.6,1.1,2,4,11,33]
    when '12high' then array[170,24,8.1,2,0.7,0.2,0.2,0.2,0.7,2,8.1,24,170]
    when '16low'  then array[16,9,2,1.4,1.4,1.2,1.1,1,0.5,1,1.1,1.2,1.4,1.4,2,9,16]
    when '16mid'  then array[110,41,10,5,3,1.5,1,0.5,0.3,0.5,1,1.5,3,5,10,41,110]
    when '16high' then array[1000,130,26,9,4,2,0.2,0.2,0.2,0.2,0.2,2,4,9,26,130,1000]
  end::numeric[];
$$;

create or replace function public.casino_plinko(p_bet bigint, p_rows int, p_risk text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare tbl numeric[] := casino_plinko_table(p_rows, p_risk); path int[] := '{}'; slot int := 0; i int; d int; mult numeric; pay bigint; bal bigint;
begin
  if tbl is null then raise exception 'Érvénytelen plinko beállítás.'; end if;
  perform casino_take(p_bet);
  for i in 1..p_rows loop
    d := case when casino_rand() < 0.5 then 0 else 1 end;
    path := path || d; slot := slot + d;
  end loop;
  mult := tbl[slot + 1];
  pay := floor(p_bet * mult);
  bal := casino_settle('plinko', p_bet, pay, jsonb_build_object('rows', p_rows, 'risk', p_risk, 'mult', mult));
  return jsonb_build_object('balance', bal, 'path', to_jsonb(path), 'slot', slot, 'mult', mult, 'payout', pay);
end $$;

-- =====================================================================
--  RULETT (európai, egy nullás)
--  bets: [{"type":"straight","value":17,"amount":10}, {"type":"red","amount":50}, ...]
--  típusok: straight(0-36), red, black, even, odd, low, high, dozen(1-3), column(1-3)
-- =====================================================================
create or replace function public.casino_roulette(p_bets jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  reds int[] := array[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
  n int; b jsonb; t text; v int; amt bigint; total bigint := 0; pay bigint := 0; k int; win boolean;
  wins jsonb := '[]'; bal bigint;
begin
  if jsonb_typeof(p_bets) <> 'array' or jsonb_array_length(p_bets) = 0 then raise exception 'Tegyél fel legalább egy tétet.'; end if;
  if jsonb_array_length(p_bets) > 40 then raise exception 'Legfeljebb 40 tét lehet egyszerre.'; end if;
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
--  KÁOSZ KERÉK (szerencsekerék-show: 1, 2, 5, 10 és négy bónuszjáték)
--  54 mező. Kódok: 1,2,5,X(=10), C=Érmefeldobás, H=Kincsvadászat,
--  P=Pachinko, T=Káosz Idő
--  bets: {"1":10,"2":0,"5":5,"10":0,"coin":5,"hunt":0,"pachinko":0,"chaos":5}
-- =====================================================================
create or replace function public.casino_wheel_layout()
returns text language sql immutable as $$ select '21C2C21P2H1X11C121H2T15125121525115251C11P12X2111X152X'::text; $$;

create or replace function public.casino_wheel(p_bets jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  keys text[] := array['1','2','5','10','coin','hunt','pachinko','chaos'];
  k text; amt bigint; total bigint := 0; pay bigint := 0; bal bigint;
  idx int; code text; spot text; top_spot text; top_mult int; mult numeric := 0;
  bonus jsonb := null; base numeric; vals jsonb; i int; arr jsonb; pick int;
  small jsonb := '[2,3,4,5,6,7,8,10,12,15,20,25,50,100]';
  smallw numeric[] := array[14,13,12,11,9,8,7,6,5,4,3,2,1,0.5];
begin
  if jsonb_typeof(p_bets) <> 'object' then raise exception 'Hibás tétek.'; end if;
  foreach k in array keys loop
    amt := coalesce((p_bets->>k)::bigint, 0);
    if amt < 0 then raise exception 'Hibás tét.'; end if;
    total := total + amt;
  end loop;
  if total < 1 then raise exception 'Tegyél fel legalább egy tétet.'; end if;
  perform casino_take(total);

  -- felső „szorzósor”: egy mező szorzót kap
  -- a körök 40%-ában van szorzó
  if casino_rand() < 0.4 then top_spot := keys[casino_int(1, 8)]; else top_spot := null; end if;
  top_mult := (casino_pick('[2,3,4,5,7,10,15,20,25,50]', array[22,18,15,12,10,8,6,4,3,2]))::int;

  idx := casino_int(0, 53);
  code := substr(casino_wheel_layout(), idx + 1, 1);
  spot := case code when '1' then '1' when '2' then '2' when '5' then '5' when 'X' then '10'
                    when 'C' then 'coin' when 'H' then 'hunt' when 'P' then 'pachinko' else 'chaos' end;

  if spot in ('1','2','5','10') then
    mult := spot::int + 1;                      -- N:1 kifizetés + tét vissza
    if spot = top_spot then mult := spot::int * top_mult + 1; end if;
  elsif spot = 'coin' then
    vals := jsonb_build_array(casino_pick(small, smallw), casino_pick(small, smallw));
    pick := casino_int(0, 1);
    base := (vals->>pick)::numeric;
    bonus := jsonb_build_object('type', 'coin', 'values', vals, 'side', pick);
  elsif spot = 'hunt' then
    arr := '[]';
    for i in 1..48 loop arr := arr || casino_pick('[5,7,10,15,20,25,50,75,100,200,500]', array[20,16,14,12,10,8,6,4,3,1.5,0.5]); end loop;
    pick := casino_int(0, 47);
    base := (arr->>pick)::numeric;
    bonus := jsonb_build_object('type', 'hunt', 'grid', arr, 'pick', pick);
  elsif spot = 'pachinko' then
    arr := '[]';
    for i in 1..16 loop arr := arr || casino_pick('[5,7,10,15,20,25,50,100,200]', array[18,16,15,13,11,9,8,4,2]); end loop;
    pick := casino_int(0, 15);
    base := (arr->>pick)::numeric;
    bonus := jsonb_build_object('type', 'pachinko', 'slots', arr, 'pick', pick);
  else
    arr := '[]';
    for i in 1..32 loop arr := arr || casino_pick('[10,15,20,25,50,75,100,150,200,250,500,1000]', array[22,18,15,13,10,7,5,3,2,1.5,0.7,0.3]); end loop;
    pick := casino_int(0, 31);
    base := (arr->>pick)::numeric;
    bonus := jsonb_build_object('type', 'chaos', 'segments', arr, 'pick', pick);
  end if;

  if bonus is not null then
    if spot = top_spot then base := base * top_mult; end if;
    bonus := bonus || jsonb_build_object('mult', base);
    mult := base + 1;
  end if;

  amt := coalesce((p_bets->>spot)::bigint, 0);
  pay := floor(amt * mult);
  bal := casino_settle('wheel', total, pay, jsonb_build_object('spot', spot, 'mult', mult));
  return jsonb_build_object('balance', bal, 'index', idx, 'spot', spot,
    'top', case when top_spot is null then null else jsonb_build_object('spot', top_spot, 'mult', top_mult) end,
    'bonus', bonus, 'payout', pay, 'bet', total);
end $$;

-- =====================================================================
--  CRASH (a szorzó nő, időben kell kiszállni)
--  szorzó(t) = e^(0.06·t) ahol t másodperc; 3% házelőny
-- =====================================================================
create or replace function public.casino_crash_mult(p_started timestamptz)
returns numeric language sql volatile as $$
  select round(floor(exp(0.06 * extract(epoch from (clock_timestamp() - p_started))) * 100) / 100, 2);
$$;

-- lezárja az összes lejárt crash kört (automatikus kiszállással vagy veszteséggel)
create or replace function public.casino_crash_resolve(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.casino_live; crash numeric; auto numeric; m numeric; pay bigint; bal bigint;
begin
  select * into r from casino_live where id = p_id and user_id = auth.uid() and game = 'crash' for update;
  if not found then raise exception 'Nincs ilyen kör.'; end if;
  crash := (r.state->>'crash')::numeric; auto := (r.state->>'auto')::numeric;
  if r.done then
    return jsonb_build_object('state', r.state->>'result', 'crash', crash, 'payout', coalesce((r.state->>'payout')::bigint, 0),
      'mult', (r.state->>'mult')::numeric, 'balance', (select balance from casino_wallets where user_id = auth.uid()));
  end if;
  m := casino_crash_mult((r.state->>'started')::timestamptz);
  if auto is not null and auto <= crash and m >= auto then
    pay := floor(r.bet * auto);
    bal := casino_settle('crash', r.bet, pay, jsonb_build_object('crash', crash, 'mult', auto));
    update casino_live set done = true, state = state || jsonb_build_object('result','cashed','payout',pay,'mult',auto) where id = r.id;
    return jsonb_build_object('state','cashed','crash',crash,'payout',pay,'mult',auto,'balance',bal);
  end if;
  if m >= crash then
    bal := casino_settle('crash', r.bet, 0, jsonb_build_object('crash', crash));
    update casino_live set done = true, state = state || jsonb_build_object('result','crashed','payout',0) where id = r.id;
    return jsonb_build_object('state','crashed','crash',crash,'payout',0,'balance',bal);
  end if;
  return jsonb_build_object('state','running','mult',m,
    'elapsed', extract(epoch from (clock_timestamp() - (r.state->>'started')::timestamptz)));
end $$;
revoke all on function public.casino_crash_resolve(uuid) from public, anon, authenticated;

create or replace function public.casino_crash_start(p_bet bigint, p_auto numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare bal bigint; crash numeric; rid uuid; old record;
begin
  -- egy félbehagyott korábbi kört (pl. bezárt fül) a mostani szorzón kiszállunk
  for old in select id from casino_live where user_id = auth.uid() and game = 'crash' and not done loop
    perform casino_crash_cashout(old.id);
  end loop;
  if p_auto is not null and p_auto < 1.01 then raise exception 'Az automatikus kiszállás legalább 1.01×.'; end if;
  bal := casino_take(p_bet);
  crash := least(1000, greatest(1, floor(0.97 / (1 - casino_rand()) * 100) / 100));
  insert into casino_live (user_id, game, bet, state)
    values (auth.uid(), 'crash', p_bet, jsonb_build_object('crash', crash, 'auto', p_auto, 'started', clock_timestamp()))
    returning id into rid;
  return jsonb_build_object('id', rid, 'balance', bal, 'elapsed', 0);
end $$;

create or replace function public.casino_crash_poll(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin return casino_crash_resolve(p_id); end $$;

create or replace function public.casino_crash_cashout(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare res jsonb; r public.casino_live; m numeric; pay bigint; bal bigint;
begin
  res := casino_crash_resolve(p_id);
  if res->>'state' <> 'running' then return res; end if;
  select * into r from casino_live where id = p_id for update;
  m := casino_crash_mult((r.state->>'started')::timestamptz);
  if m >= (r.state->>'crash')::numeric then return casino_crash_resolve(p_id); end if;
  pay := floor(r.bet * m);
  bal := casino_settle('crash', r.bet, pay, jsonb_build_object('crash', (r.state->>'crash')::numeric, 'mult', m));
  update casino_live set done = true, state = state || jsonb_build_object('result','cashed','payout',pay,'mult',m) where id = r.id;
  return jsonb_build_object('state','cashed','crash',(r.state->>'crash')::numeric,'payout',pay,'mult',m,'balance',bal);
end $$;

-- =====================================================================
--  TENGERI PILÓTA (repülős játék: szorzók gyűjtése, landolás a hajón)
--  p_speed: 1 lassú, 2 normál, 3 gyors, 4 turbó
-- =====================================================================
create or replace function public.casino_avia(p_bet bigint, p_speed int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  n int; i int; ev jsonb; events jsonb := '[]'; c numeric := 1; land boolean; pay bigint := 0; bal bigint;
  pl numeric;
begin
  if p_speed not between 1 and 4 then raise exception 'Érvénytelen sebesség.'; end if;
  perform casino_take(p_bet);
  n := case p_speed when 1 then casino_int(2,4) when 2 then casino_int(3,5) when 3 then casino_int(4,7) else casino_int(6,9) end;
  pl := case p_speed when 1 then 0.24 when 2 then 0.19 when 3 then 0.15 else 0.12 end;
  for i in 1..n loop
    ev := casino_pick('[["add",1],["add",2],["add",5],["add",10],["mul",2],["mul",3],["mul",4],["mul",5],["rocket",0]]',
                      array[34,16,5,1.5,6,2,0.8,0.5,34.2]);
    if ev->>0 = 'add' then c := c + (ev->>1)::numeric;
    elsif ev->>0 = 'mul' then c := c * (ev->>1)::numeric;
    else c := greatest(0.1, round(c / 2, 2)); end if;
    c := least(c, 250);
    events := events || jsonb_build_array(jsonb_build_object('type', ev->>0, 'value', (ev->>1)::numeric, 'total', c));
  end loop;
  land := casino_rand() < pl;
  if land then pay := floor(p_bet * c); end if;
  bal := casino_settle('avia', p_bet, pay, jsonb_build_object('speed', p_speed, 'mult', c, 'land', land));
  return jsonb_build_object('balance', bal, 'events', events, 'mult', c, 'land', land, 'payout', pay);
end $$;

-- =====================================================================
--  BLACKJACK (6 pakli, az osztó 17-nél megáll, blackjack 3:2)
--  kártyák: rang + szín, pl. "AS", "TD", "7H"
-- =====================================================================
create or replace function public.casino_bj_value(p_cards text[])
returns int language plpgsql immutable as $$
declare total int := 0; aces int := 0; c text; r text;
begin
  foreach c in array p_cards loop
    r := left(c, 1);
    if r = 'A' then total := total + 11; aces := aces + 1;
    elsif r in ('T','J','Q','K') then total := total + 10;
    else total := total + r::int; end if;
  end loop;
  while total > 21 and aces > 0 loop total := total - 10; aces := aces - 1; end loop;
  return total;
end $$;

create or replace function public.casino_bj_view(r public.casino_live, p_balance bigint)
returns jsonb language plpgsql stable as $$
declare st jsonb := r.state; dealer jsonb := st->'dealer';
begin
  if not r.done then dealer := jsonb_build_array(dealer->0, null); end if;
  return jsonb_build_object('id', r.id, 'bet', (st->>'bet')::bigint, 'player', st->'player', 'dealer', dealer,
    'done', r.done, 'result', st->'result', 'payout', coalesce((st->>'payout')::bigint, 0),
    'player_value', casino_bj_value(array(select jsonb_array_elements_text(st->'player'))),
    'dealer_value', case when r.done then casino_bj_value(array(select jsonb_array_elements_text(st->'dealer'))) else null end,
    'can_double', not r.done and jsonb_array_length(st->'player') = 2,
    'balance', p_balance);
end $$;

-- a kör lezárása: osztó húz, kiértékelés, kifizetés
create or replace function public.casino_bj_finish(p_id uuid, p_dealer_plays boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.casino_live; st jsonb; deck text[]; player text[]; dealer text[]; pv int; dv int;
  bet bigint; pay bigint := 0; res text; bal bigint; pbj boolean; dbj boolean;
begin
  select * into r from casino_live where id = p_id for update;
  st := r.state; bet := (st->>'bet')::bigint;
  deck := array(select jsonb_array_elements_text(st->'deck'));
  player := array(select jsonb_array_elements_text(st->'player'));
  dealer := array(select jsonb_array_elements_text(st->'dealer'));
  pv := casino_bj_value(player);
  pbj := array_length(player, 1) = 2 and pv = 21 and not coalesce((st->>'doubled')::boolean, false);
  if p_dealer_plays and pv <= 21 and not pbj then
    while casino_bj_value(dealer) < 17 loop
      dealer := dealer || deck[1]; deck := deck[2:];
    end loop;
  end if;
  dv := casino_bj_value(dealer);
  dbj := array_length(dealer, 1) = 2 and dv = 21;
  if pv > 21 then res := 'bust';
  elsif pbj and dbj then res := 'push'; pay := bet;
  elsif pbj then res := 'blackjack'; pay := bet + floor(bet * 1.5);
  elsif dbj then res := 'dealer_bj';
  elsif dv > 21 then res := 'dealer_bust'; pay := bet * 2;
  elsif pv > dv then res := 'win'; pay := bet * 2;
  elsif pv = dv then res := 'push'; pay := bet;
  else res := 'lose'; end if;
  bal := casino_settle('blackjack', bet, pay, jsonb_build_object('result', res, 'player', pv, 'dealer', dv));
  update casino_live set done = true,
    state = st || jsonb_build_object('deck', to_jsonb(deck), 'dealer', to_jsonb(dealer), 'result', res, 'payout', pay)
    where id = p_id returning * into r;
  return casino_bj_view(r, bal);
end $$;
revoke all on function public.casino_bj_finish(uuid, boolean), public.casino_bj_view(public.casino_live, bigint) from public, anon, authenticated;

create or replace function public.casino_bj_start(p_bet bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare deck text[]; bal bigint; rid uuid; r public.casino_live; player text[]; dealer text[]; old record;
begin
  -- félbehagyott kör: a játékos „megáll”
  for old in select id from casino_live where user_id = auth.uid() and game = 'blackjack' and not done loop
    perform casino_bj_finish(old.id, true);
  end loop;
  bal := casino_take(p_bet);
  select array_agg(c order by casino_rand()) into deck from (
    select rk || st as c from unnest(string_to_array('A,2,3,4,5,6,7,8,9,T,J,Q,K', ',')) rk,
      unnest(string_to_array('S,H,D,C', ',')) st, generate_series(1, 6)) d;
  player := array[deck[1], deck[3]]; dealer := array[deck[2], deck[4]]; deck := deck[5:];
  insert into casino_live (user_id, game, bet, state)
    values (auth.uid(), 'blackjack', p_bet, jsonb_build_object('bet', p_bet, 'deck', to_jsonb(deck), 'player', to_jsonb(player), 'dealer', to_jsonb(dealer)))
    returning * into r;
  rid := r.id;
  -- blackjack valamelyik félnél: azonnal vége
  if casino_bj_value(player) = 21 or casino_bj_value(dealer) = 21 then
    return casino_bj_finish(rid, false);
  end if;
  return casino_bj_view(r, bal);
end $$;

create or replace function public.casino_bj_action(p_id uuid, p_action text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.casino_live; st jsonb; deck text[]; player text[]; bal bigint; bet bigint;
begin
  select * into r from casino_live where id = p_id and user_id = auth.uid() and game = 'blackjack' for update;
  if not found or r.done then raise exception 'Ez a leosztás már véget ért.'; end if;
  st := r.state; bet := (st->>'bet')::bigint;
  deck := array(select jsonb_array_elements_text(st->'deck'));
  player := array(select jsonb_array_elements_text(st->'player'));
  if p_action = 'stand' then return casino_bj_finish(p_id, true); end if;
  if p_action = 'double' then
    if array_length(player, 1) <> 2 then raise exception 'Duplázni csak az első két lapnál lehet.'; end if;
    perform casino_take(bet);
    bet := bet * 2;
    player := player || deck[1]; deck := deck[2:];
    update casino_live set state = st || jsonb_build_object('bet', bet, 'doubled', true, 'deck', to_jsonb(deck), 'player', to_jsonb(player)) where id = p_id;
    return casino_bj_finish(p_id, true);
  end if;
  if p_action <> 'hit' then raise exception 'Ismeretlen lépés.'; end if;
  player := player || deck[1]; deck := deck[2:];
  update casino_live set state = st || jsonb_build_object('deck', to_jsonb(deck), 'player', to_jsonb(player)) where id = p_id returning * into r;
  if casino_bj_value(player) >= 21 then return casino_bj_finish(p_id, casino_bj_value(player) = 21); end if;
  select balance into bal from casino_wallets where user_id = auth.uid();
  return casino_bj_view(r, bal);
end $$;

-- folyamatban lévő leosztás visszatöltése (pl. oldalfrissítés után)
create or replace function public.casino_bj_current()
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.casino_live; bal bigint;
begin
  select * into r from casino_live where user_id = auth.uid() and game = 'blackjack' and not done order by created_at desc limit 1;
  if not found then return null; end if;
  select balance into bal from casino_wallets where user_id = auth.uid();
  return casino_bj_view(r, bal);
end $$;

-- ---------- Jogosultságok: csak a nyilvános játékfüggvények hívhatók ----------
revoke all on function public.casino_rand(), public.casino_int(int, int), public.casino_pick(jsonb, numeric[]) from public, anon;
grant execute on function
  public.casino_state(), public.casino_daily(), public.casino_top(),
  public.casino_plinko(bigint, int, text), public.casino_roulette(jsonb), public.casino_wheel(jsonb),
  public.casino_crash_start(bigint, numeric), public.casino_crash_poll(uuid), public.casino_crash_cashout(uuid),
  public.casino_avia(bigint, int),
  public.casino_bj_start(bigint), public.casino_bj_action(uuid, text), public.casino_bj_current()
to authenticated;
