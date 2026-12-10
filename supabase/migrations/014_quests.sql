-- =====================================================================
--  014 — Küldetések és achievementek
--  Napi küldetések (naponta 4, mindenkinek ugyanaz), heti küldetések
--  (hetente 3), napi/heti láda, és 24 egyszeri achievement.
--  A haladást a lejátszott körökből számolja (csak a legalább 10 coin
--  tétű körök számítanak). A jutalom a kaszinó-egyenlegre megy.
--
--  Előfeltétel: 005, 010, 012
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

create table if not exists public.quest_claims (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  qid        text not null,
  period     date not null,
  reward     bigint not null,
  created_at timestamptz not null default now(),
  primary key (user_id, qid, period)
);
alter table public.quest_claims enable row level security;

-- A küldetések listája (cél és jutalom). A szövegeket a js/casino/quests.js adja.
create or replace function public.quest_defs()
returns jsonb language sql immutable as $$
  select '{"daily":[{"id":"d_rounds","m":"rounds","g":20,"r":1000},{"id":"d_wins","m":"wins","g":10,"r":1500},{"id":"d_daily","m":"daily","g":1,"r":500},{"id":"d_mult","m":"mult","g":5,"r":2000},{"id":"d_games","m":"games","g":3,"r":1500},{"id":"d_profit","m":"profit","g":5000,"r":2500},{"id":"d_wager","m":"wagered","g":20000,"r":2000},{"id":"d_plinko","m":"plinko","g":30,"r":1000},{"id":"d_crash","m":"crash_w","g":5,"r":1500},{"id":"d_bj","m":"bj_w","g":3,"r":1500},{"id":"d_roul","m":"roulette","g":15,"r":1000},{"id":"d_fs","m":"fs","g":1,"r":500},{"id":"d_wheel","m":"wheel","g":10,"r":1000},{"id":"d_avia","m":"avia_w","g":3,"r":1500}],"weekly":[{"id":"w_rounds","m":"rounds","g":300,"r":15000},{"id":"w_wins","m":"wins","g":100,"r":20000},{"id":"w_mult","m":"mult","g":25,"r":25000},{"id":"w_profit","m":"profit","g":100000,"r":30000},{"id":"w_streak","m":"streak","g":3,"r":5000},{"id":"w_games","m":"games","g":6,"r":10000},{"id":"w_wager","m":"wagered","g":1000000,"r":25000},{"id":"w_best","m":"best","g":50000,"r":20000}],"ach":[{"id":"a_first","m":"wins","g":1,"r":500},{"id":"a_r100","m":"rounds","g":100,"r":2000},{"id":"a_r1k","m":"rounds","g":1000,"r":20000},{"id":"a_r10k","m":"rounds","g":10000,"r":150000},{"id":"a_w100","m":"wins","g":100,"r":5000},{"id":"a_w1k","m":"wins","g":1000,"r":50000},{"id":"a_x10","m":"mult","g":10,"r":5000},{"id":"a_x50","m":"mult","g":50,"r":25000},{"id":"a_x100","m":"mult","g":100,"r":75000},{"id":"a_big","m":"best","g":100000,"r":10000},{"id":"a_mega","m":"best","g":1000000,"r":100000},{"id":"a_wag1m","m":"wagered","g":1000000,"r":10000},{"id":"a_wag100m","m":"wagered","g":100000000,"r":200000},{"id":"a_all","m":"games","g":6,"r":5000},{"id":"a_bj100","m":"bj_w","g":100,"r":20000},{"id":"a_crash50","m":"crash_w","g":50,"r":15000},{"id":"a_streak7","m":"streak","g":7,"r":10000},{"id":"a_fs25","m":"fs","g":25,"r":5000},{"id":"a_pay","m":"pay","g":1,"r":1000},{"id":"a_q10","m":"quests","g":10,"r":10000},{"id":"a_q100","m":"quests","g":100,"r":100000},{"id":"a_lv25","m":"level","g":25,"r":10000},{"id":"a_lv50","m":"level","g":50,"r":25000},{"id":"a_lv100","m":"level","g":100,"r":250000}]}'::jsonb || '{"daily_all": 3000, "weekly_all": 30000}'::jsonb;
$$;

-- Statisztika egy időponttól (csak belső használatra)
create or replace function public.quest_stats(p_uid uuid, p_since timestamptz)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'rounds',   count(*) filter (where g),
    'wins',     count(*) filter (where g and payout > bet),
    'wagered',  coalesce(sum(bet) filter (where g), 0),
    'profit',   coalesce(sum(payout - bet) filter (where g and payout > bet), 0),
    'mult',     coalesce(round(max(payout::numeric / nullif(bet, 0)) filter (where g), 2), 0),
    'best',     greatest(coalesce(max(payout - bet) filter (where g), 0), 0),
    'games',    count(distinct game) filter (where g),
    'plinko',   count(*) filter (where g and game = 'plinko'),
    'roulette', count(*) filter (where g and game = 'roulette'),
    'wheel',    count(*) filter (where g and game = 'wheel'),
    'crash_w',  count(*) filter (where g and game = 'crash' and payout > bet),
    'bj_w',     count(*) filter (where g and game = 'blackjack' and payout > bet),
    'avia_w',   count(*) filter (where g and game = 'avia' and payout > bet),
    'daily',    count(*) filter (where game = 'daily'),
    'fs',       count(*) filter (where game = 'freespin'),
    'pay',      count(*) filter (where game = 'pay_out'))
  from (select game, bet, payout,
               (game in ('plinko','roulette','wheel','crash','avia','blackjack') and bet >= 10) as g
          from casino_rounds where user_id = p_uid and created_at >= p_since) r;
$$;

-- Egy lista kiértékelése: haladás (p) + felvette-e már
create or replace function public.quest_eval(p_uid uuid, p_items jsonb, p_stats jsonb, p_period date)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(i || jsonb_build_object(
           'p', least(coalesce((p_stats->>(i->>'m'))::numeric, 0), (i->>'g')::numeric),
           'claimed', exists(select 1 from quest_claims c where c.user_id = p_uid and c.qid = i->>'id' and c.period = p_period))
         order by o), '[]'::jsonb)
    from jsonb_array_elements(p_items) with ordinality t(i, o);
$$;

create or replace function public.quest_state()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
  today date := (now() at time zone 'Europe/Budapest')::date;
  wk date := date_trunc('week', (now() at time zone 'Europe/Budapest'))::date;
  dn int := today - date '2026-01-01';
  wn int := (wk - date '2026-01-05') / 7;
  defs jsonb := quest_defs(); dl jsonb; wl jsonb; al jsonb; st jsonb; extra jsonb;
  wal casino_wallets; strk int := 0; lvl int := 1; qn int;
begin
  if uid is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  select * into wal from casino_wallets where user_id = uid;
  if found and wal.last_daily >= today - 1 then strk := wal.streak; end if;
  select coalesce(level, 1) into lvl from profiles where id = uid;
  select count(*) into qn from quest_claims where user_id = uid and (qid like 'd\_%' or qid like 'w\_%') and qid not like '%\_all';
  extra := jsonb_build_object('streak', strk, 'level', coalesce(lvl, 1), 'quests', qn);

  -- a mai 4 és a heti 3 küldetés (napról napra / hétről hétre továbblép)
  select jsonb_agg(defs->'daily'->(((5 * v + 3 * dn) % 14 + 14) % 14) order by v) into dl from generate_series(0, 3) v;
  select jsonb_agg(defs->'weekly'->(((3 * v + wn) % 8 + 8) % 8) order by v) into wl from generate_series(0, 2) v;

  st := quest_stats(uid, today::timestamp at time zone 'Europe/Budapest') || extra;
  dl := quest_eval(uid, dl, st, today);
  st := quest_stats(uid, wk::timestamp at time zone 'Europe/Budapest') || extra;
  wl := quest_eval(uid, wl, st, wk);
  st := quest_stats(uid, '-infinity') || extra;
  al := quest_eval(uid, defs->'ach', st, date '2000-01-01');

  return jsonb_build_object(
    'daily', dl, 'weekly', wl, 'ach', al,
    'daily_all', jsonb_build_object('r', (defs->>'daily_all')::bigint,
        'done', not exists(select 1 from jsonb_array_elements(dl) e where not (e.value->>'claimed')::boolean),
        'claimed', exists(select 1 from quest_claims where user_id = uid and qid = 'd_all' and period = today)),
    'weekly_all', jsonb_build_object('r', (defs->>'weekly_all')::bigint,
        'done', not exists(select 1 from jsonb_array_elements(wl) e where not (e.value->>'claimed')::boolean),
        'claimed', exists(select 1 from quest_claims where user_id = uid and qid = 'w_all' and period = wk)),
    'daily_reset', ((today + 1)::timestamp at time zone 'Europe/Budapest'),
    'weekly_reset', ((wk + 7)::timestamp at time zone 'Europe/Budapest'));
end $$;

-- Jutalom felvétele
create or replace function public.quest_claim(p_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w casino_wallets; st jsonb; item jsonb; per date; amt bigint;
  today date := (now() at time zone 'Europe/Budapest')::date;
  wk date := date_trunc('week', (now() at time zone 'Europe/Budapest'))::date;
begin
  w := casino_wallet_lock();           -- egyszerre csak egy felvétel / felhasználó
  st := quest_state();
  if p_id = 'd_all' then item := st->'daily_all'; per := today;
  elsif p_id = 'w_all' then item := st->'weekly_all'; per := wk;
  else
    select e.value into item from jsonb_array_elements((st->'daily') || (st->'weekly') || (st->'ach')) e where e.value->>'id' = p_id;
    if item is null then raise exception 'Ez a küldetés most nem elérhető.'; end if;
    per := case when p_id like 'd\_%' then today when p_id like 'w\_%' then wk else date '2000-01-01' end;
    if (item->>'p')::numeric < (item->>'g')::numeric then raise exception 'Ez még nincs teljesítve.'; end if;
    item := item || jsonb_build_object('done', true);
  end if;
  if (item->>'claimed')::boolean then raise exception 'Ezt a jutalmat már felvetted.'; end if;
  if not (item->>'done')::boolean then raise exception 'Előbb vedd fel az összes küldetés jutalmát.'; end if;
  amt := (item->>'r')::bigint;

  insert into quest_claims (user_id, qid, period, reward) values (w.user_id, p_id, per, amt) on conflict do nothing;
  if not found then raise exception 'Ezt a jutalmat már felvetted.'; end if;
  update casino_wallets set balance = balance + amt, updated_at = now() where user_id = w.user_id returning balance into w.balance;
  insert into casino_rounds (user_id, game, bet, payout, detail)
    values (w.user_id, case when p_id like 'a\_%' then 'ach' else 'quest' end, 0, amt, jsonb_build_object('id', p_id));
  return jsonb_build_object('balance', w.balance, 'amount', amt, 'id', p_id, 'state', quest_state());
end $$;

-- A legutóbb megszerzett achievementek (futószalaghoz)
create or replace function public.quest_recent_ach()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(t order by t.created_at desc), '[]'::jsonb) from (
    select p.username, p.display_name, p.color, c.qid, c.created_at
      from quest_claims c join profiles p on p.id = c.user_id
     where c.qid like 'a\_%' order by c.created_at desc limit 6) t;
$$;

revoke all on function public.quest_stats(uuid, timestamptz), public.quest_eval(uuid, jsonb, jsonb, date) from public, anon, authenticated;
revoke all on function public.quest_state(), public.quest_claim(text), public.quest_recent_ach() from public, anon;
grant execute on function public.quest_state(), public.quest_claim(text), public.quest_recent_ach(), public.quest_defs() to authenticated;

select 'ok' as eredmeny, jsonb_array_length(public.quest_defs()->'ach') as achievementek;
