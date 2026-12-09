-- =====================================================================
--  006 — Ajándék: minden eddig regisztrált fiók kap 100 000 coint
--  Előfeltétel: a 005_casino.sql már lefutott.
--
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható: aki már megkapta, az nem kapja meg újra.
-- =====================================================================

-- akinek még nincs tárcája, annak létrehozzuk (1000 kezdő coin)
insert into public.casino_wallets (user_id)
select p.id from public.profiles p
on conflict (user_id) do nothing;

-- 100 000 coin mindenkinek, aki még nem kapta meg ezt az ajándékot
with gift as (
  select w.user_id from public.casino_wallets w
  where not exists (
    select 1 from public.casino_rounds r
    where r.user_id = w.user_id and r.game = 'gift' and r.detail->>'id' = 'gift-100k-2026-12'
  )
), upd as (
  update public.casino_wallets w set balance = balance + 100000, updated_at = now()
  from gift where w.user_id = gift.user_id
  returning w.user_id
)
insert into public.casino_rounds (user_id, game, bet, payout, detail)
select user_id, 'gift', 0, 100000, jsonb_build_object('id', 'gift-100k-2026-12') from upd;

-- ellenőrzés: ki mennyit kapott
select p.username, w.balance from public.casino_wallets w join public.profiles p on p.id = w.user_id order by w.balance desc;
