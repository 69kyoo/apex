-- =====================================================================
--  017 — Napi toplista: a saját mai statisztikád és a nap bajnoka
--  Ma (magyar idő szerint éjféltől) lejátszott valódi játékkörök alapján:
--  legnagyobb nyerés, legnagyobb bukás, nettó, körök száma, legnagyobb
--  szorzó. A "nap bajnoka" az, akinek ma a legnagyobb egyetlen nyerése
--  volt (ha te vagy az, a második helyezettel hasonlít össze); a "nap nagy bukója" az, aki ma a legtöbbet bukta egy körben.
--  Bejelentkezett felhasználók láthatják, kívülről nem.
--
--  Előfeltétel: 005_casino.sql, 013_last_wins.sql
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

create or replace function public.casino_daily_top()
returns jsonb language sql stable security definer set search_path = public as $$
  with r as (
    select user_id, game, bet, payout, payout - bet as d
      from casino_rounds
     where game in ('plinko','roulette','wheel','crash','avia','blackjack') and bet > 0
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
    select s.user_id, jsonb_build_object(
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
    'top',    (select v from j where best_win > 0 order by best_win desc, net desc limit 1),
    'runner', (select v from j where best_win > 0 order by best_win desc, net desc offset 1 limit 1),
    'loser',  (select v from j where worst_loss > 0 order by worst_loss desc, net asc limit 1),
    'players', (select count(*) from j),
    'day',    (now() at time zone 'Europe/Budapest')::date);
$$;

revoke all on function public.casino_daily_top() from public, anon;
grant execute on function public.casino_daily_top() to authenticated;

select 'ok' as eredmeny, public.casino_daily_top()->>'players' as mai_jatekosok;
