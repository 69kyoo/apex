-- =====================================================================
--  016 — Küldetések és achievementek nullázása mindenkinek
--  A haladás ezentúl csak a futtatás pillanata utáni körökből számolódik,
--  és minden eddigi felvétel törlődik (az achievementek újra
--  megszerezhetők). A már jóváírt coinok maradnak, a körök előzményei,
--  a ranglista és a szintek nem változnak.
--
--  Előfeltétel: 014_quests.sql
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Újrafuttatva újra nulláz (új kezdőidőpont).
-- =====================================================================

-- A kezdőidőpont: a futtatás pillanata
do $$ begin
  execute format('create or replace function public.quest_epoch() returns timestamptz language sql immutable as %L',
                 format('select %L::timestamptz', now()));
end $$;

-- A statisztika a kezdőidőpont előtti köröket nem számolja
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
          from casino_rounds where user_id = p_uid and created_at >= greatest(p_since, quest_epoch())) r;
$$;
revoke all on function public.quest_stats(uuid, timestamptz) from public, anon, authenticated;

-- Minden eddigi küldetés- és achievement-felvétel törlése
delete from public.quest_claims;

select 'ok' as eredmeny, public.quest_epoch() as kezdes, (select count(*) from public.quest_claims) as felvetelek;
