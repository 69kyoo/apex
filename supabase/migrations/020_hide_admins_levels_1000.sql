-- =====================================================================
--  020 — Adminok rejtve a toplistákról + szintek 1000-ig
--
--  1) Adminisztrátor fiókok (rang ≥ 9) nem jelennek meg egyik toplistán
--     sem: kaszinó ranglista, szint-ranglista, legutóbbi nyerések,
--     napi toplista (bajnok, második, legnagyobb bukás, játékosszám).
--     Az admin a saját napi statisztikáját továbbra is látja.
--  2) A szintplafon 100 helyett 1000. A képlet ugyanaz, így senki szintje
--     nem változik visszafelé. Aki eddig a 100-as plafonon gyűjtötte az
--     XP-t, most megkapja a felette lévő szinteket és a jutalmukat.
--     Új nagy bónusz minden 100. szintnél.
--
--  Előfeltétel: 012, 017, 018 már lefutott.
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

-- ---------- 1) adminok elrejtése ----------
create or replace function public.casino_hidden(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select r.rank >= 9 from public.profiles p join public.roles r on r.key = p.role where p.id = p_user), false);
$$;
revoke all on function public.casino_hidden(uuid) from public, anon, authenticated;

create or replace function public.casino_top()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(t), '[]'::jsonb) from (
    select p.username, p.color, w.balance, w.won_total
      from casino_wallets w join profiles p on p.id = w.user_id
     where not casino_hidden(p.id)
     order by w.balance desc limit 10) t;
$$;

create or replace function public.level_top()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(t), '[]'::jsonb) from (
    select id, username, display_name, color, level, xp from profiles
     where xp > 0 and not casino_hidden(id) order by xp desc limit 10) t;
$$;

create or replace function public.casino_last_wins(p_limit int default 8)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(t order by t.created_at desc), '[]'::jsonb) from (
    select p.username, p.display_name, p.color, r.game, r.bet, r.payout,
           r.payout - r.bet as profit, r.created_at
      from casino_rounds r join profiles p on p.id = r.user_id
     where casino_is_game(r.game) and r.payout > r.bet and not casino_hidden(p.id)
     order by r.created_at desc
     limit least(greatest(coalesce(p_limit, 8), 1), 20)) t;
$$;

create or replace function public.casino_daily_top()
returns jsonb language sql stable security definer set search_path = public as $$
  with r as (
    select user_id, game, bet, payout, payout - bet as d
      from casino_rounds
     where casino_is_game(game) and bet > 0
       and created_at >= ((now() at time zone 'Europe/Budapest')::date::timestamp at time zone 'Europe/Budapest')
  ), s as (
    select user_id,
           count(*) as rounds,
           count(*) filter (where d > 0) as wins,
           greatest(coalesce(max(d), 0), 0) as best_win,
           greatest(coalesce(-min(d), 0), 0) as worst_loss,
           coalesce(sum(d), 0) as net,
           coalesce(sum(bet), 0) as wagered,
           coalesce(round(max(payout::numeric / bet), 2), 0) as best_mult,
           (array_agg(game order by d desc))[1] as best_game,
           (array_agg(game order by d asc))[1] as worst_game
      from r group by user_id
  ), j as (
    select s.user_id, casino_hidden(s.user_id) as hidden, jsonb_build_object(
             'username', p.username, 'display_name', p.display_name, 'color', p.color,
             'rounds', s.rounds, 'wins', s.wins, 'best_win', s.best_win, 'worst_loss', s.worst_loss,
             'net', s.net, 'wagered', s.wagered, 'best_mult', s.best_mult,
             'best_game', case when s.best_win > 0 then s.best_game end,
             'worst_game', case when s.worst_loss > 0 then s.worst_game end,
             'is_me', s.user_id = auth.uid()) as v, s.best_win, s.worst_loss, s.net
      from s join profiles p on p.id = s.user_id
  )
  select jsonb_build_object(
    'me',     (select v from j where user_id = auth.uid()),
    'top',    (select v from j where not hidden and best_win > 0 order by best_win desc, net desc limit 1),
    'runner', (select v from j where not hidden and best_win > 0 order by best_win desc, net desc offset 1 limit 1),
    'loser',  (select v from j where not hidden and worst_loss > 0 order by worst_loss desc, net asc limit 1),
    'players', (select count(*) from j where not hidden),
    'day',    (now() at time zone 'Europe/Budapest')::date);
$$;

-- a Nyomvonal játék ranglistája (eddig közvetlenül a táblából olvasta a böngésző)
create or replace function public.score_top(p_game text default 'nyomvonal')
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(b order by b.score desc, b.created_at), '[]'::jsonb) from (
    select * from (
      select distinct on (h.user_id) h.user_id, h.score, h.created_at
        from highscores h
       where h.game = coalesce(p_game, 'nyomvonal') and not casino_hidden(h.user_id)
       order by h.user_id, h.score desc, h.created_at) x
     order by x.score desc, x.created_at limit 10) b;
$$;

revoke all on function public.casino_top(), public.level_top(), public.casino_last_wins(int), public.casino_daily_top(), public.score_top(text) from public, anon;
grant execute on function public.casino_top(), public.level_top(), public.casino_last_wins(int), public.casino_daily_top(), public.score_top(text) to authenticated;

-- ---------- 2) szintek 1000-ig ----------
create or replace function public.level_reward(l int)
returns bigint language sql immutable as $$
  select (l * 500 + case when l % 100 = 0 then l * 10000 when l % 10 = 0 then l * 5000 else 0 end)::bigint;
$$;

create or replace function public.level_of(p_xp bigint)
returns table (lvl int, into_lvl bigint, need bigint) language plpgsql immutable as $$
declare l int := 1; rest bigint := greatest(p_xp, 0);
begin
  while l < 1000 and rest >= level_need(l) loop
    rest := rest - level_need(l); l := l + 1;
  end loop;
  lvl := l; into_lvl := rest; need := case when l >= 1000 then 0 else level_need(l) end;
  return next;
end $$;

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
    'next_reward', case when lv.lvl >= 1000 then 0 else level_reward(lv.lvl + 1) end,
    'events', ev, 'balance', bal);
end $$;

-- akik a 100-as plafonon ragadtak: megkapják a felette járó szinteket és jutalmukat
do $$
declare p record; nl int; l int; total bigint;
begin
  for p in select id, level, xp from public.profiles where level >= 100 loop
    select lvl into nl from public.level_of(p.xp);
    if nl > p.level then
      total := 0;
      for l in p.level + 1 .. nl loop
        insert into public.level_events (user_id, level, reward) values (p.id, l, public.level_reward(l));
        total := total + public.level_reward(l);
      end loop;
      update public.profiles set level = nl where id = p.id;
      insert into public.casino_wallets (user_id) values (p.id) on conflict (user_id) do nothing;
      update public.casino_wallets set balance = balance + total, updated_at = now() where user_id = p.id;
      insert into public.casino_rounds (user_id, game, bet, payout, detail)
        values (p.id, 'levelup', 0, total, jsonb_build_object('from', p.level, 'to', nl));
    end if;
  end loop;
end $$;

select 'ok' as eredmeny, (select lvl from public.level_of(2000000000)) as max_szint, public.level_reward(1000) as szint_1000_jutalom;
