-- =====================================================================
--  023 — Élő kijelző: kimagasló nyeremények a kaszinóban
--  Kimagasló: legalább 10 000 coin nyereség, vagy legalább 20× szorzó
--  (és legalább 1 000 coin nyereség). Fokozatok:
--    1 = NAGY, 2 = MEGA (100 000+ vagy 100×+), 3 = LEGENDÁS (1 000 000+ vagy 1000×+)
--  Időszak: 'live' (legutóbbiak), 'today' (ma legnagyobbak),
--           'week' (7 nap legnagyobbak), 'all' (örök rekordok).
--  Az adminok rejtve maradnak, mint a toplistákon.
--
--  Előfeltétel: 005_casino.sql, 020_hide_admins_levels_1000.sql
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

create index if not exists casino_rounds_wins_idx on public.casino_rounds (created_at desc) where payout > bet;

create or replace function public.casino_big_wins(p_period text default 'live', p_limit int default 12)
returns jsonb language sql stable security definer set search_path = public as $$
  with big as (
    select r.id, p.username, p.display_name, p.color, p.avatar_url, r.game, r.bet, r.payout,
           r.payout - r.bet as profit,
           round(r.payout::numeric / nullif(r.bet, 0), 2) as mult,
           r.created_at
      from casino_rounds r join profiles p on p.id = r.user_id
     where casino_is_game(r.game) and r.bet > 0 and r.payout > r.bet
       and (r.payout - r.bet >= 10000 or (r.payout >= r.bet * 20 and r.payout - r.bet >= 1000))
       and not casino_hidden(p.id)
       and r.created_at >= case coalesce(p_period, 'live')
             when 'today' then ((now() at time zone 'Europe/Budapest')::date::timestamp at time zone 'Europe/Budapest')
             when 'week' then now() - interval '7 days'
             when 'live' then now() - interval '30 days'
             else '-infinity'::timestamptz end
  ), ranked as (
    select b.*,
           case when b.profit >= 1000000 or b.mult >= 1000 then 3
                when b.profit >= 100000 or b.mult >= 100 then 2 else 1 end as tier
      from big b
     order by case when coalesce(p_period, 'live') = 'live' then extract(epoch from b.created_at) else b.profit end desc
     limit least(greatest(coalesce(p_limit, 12), 1), 30)
  )
  select coalesce(jsonb_agg(to_jsonb(ranked) order by
           case when coalesce(p_period, 'live') = 'live' then extract(epoch from created_at) else profit end desc), '[]'::jsonb)
    from ranked;
$$;

revoke all on function public.casino_big_wins(text, int) from public, anon;
grant execute on function public.casino_big_wins(text, int) to authenticated;

select 'ok' as eredmeny, jsonb_array_length(public.casino_big_wins('all', 30)) as kimagaslo_nyeremenyek;
