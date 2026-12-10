-- =====================================================================
--  013 — Legutóbbi nyerések a közös kasszához
--  Ki nyert legutoljára, mennyit, és melyik játékon. Csak valódi játék
--  nyereménye számít (ahol a kifizetés nagyobb a tétnél).
--  Bejelentkezett felhasználók láthatják, kívülről nem.
--
--  Előfeltétel: 005_casino.sql
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

create index if not exists casino_rounds_created_idx on public.casino_rounds (created_at desc);

create or replace function public.casino_last_wins(p_limit int default 8)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(t order by t.created_at desc), '[]'::jsonb) from (
    select p.username, p.display_name, p.color, r.game, r.bet, r.payout,
           r.payout - r.bet as profit, r.created_at
      from casino_rounds r join profiles p on p.id = r.user_id
     where r.game in ('plinko','roulette','wheel','crash','avia','blackjack') and r.payout > r.bet
     order by r.created_at desc
     limit least(greatest(coalesce(p_limit, 8), 1), 20)) t;
$$;

revoke all on function public.casino_last_wins(int) from public, anon;
grant execute on function public.casino_last_wins(int) to authenticated;

select 'ok' as eredmeny, jsonb_array_length(public.casino_last_wins(5)) as legutobbi_nyeresek;
