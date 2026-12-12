-- =====================================================================
--  029 — Seszták-páncélterem: jutalom minden kinyitásért
--  A kaszinó főoldalán a 3D páncélajtó minden kinyitása véletlen összeget
--  ír jóvá (25–5 000 coin, átlagosan kb. 290), és kb. 1% eséllyel előkerül
--  a titkos páncélszekrény: 6 500 000 000 coin.
--  Visszaélés ellen: 5 másodpercenként legfeljebb egy nyitás (ennyi az
--  ajtó animációja), és a kaszinóból kitiltottak nem nyithatják.
--  A körnaplóba 'vault' játékként kerül (0 tét), mint az ingyen pörgetés.
--
--  Előfeltétel: 005_casino.sql, 027_admin_vault.sql
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

alter table public.casino_wallets add column if not exists vault_at timestamptz;

create or replace function public.casino_vault_open()
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; secret boolean; amt bigint;
  vals bigint[] := array[25, 50, 100, 150, 250, 500, 1000, 2500, 5000];
  wts  int[]    := array[22, 20, 18, 13, 10,  8,    5,    3,    1];   -- összesen 100
  r numeric; i int; ban timestamptz;
begin
  w := casino_wallet_lock();
  select casino_banned_until into ban from profiles where id = w.user_id;
  if ban is not null and ban > now() then
    raise exception 'Ki vagy tiltva a kaszinóból eddig: %.', to_char(ban at time zone 'Europe/Budapest', 'YYYY.MM.DD HH24:MI') using errcode = 'P0001';
  end if;
  if w.vault_at is not null and w.vault_at > now() - interval '5 seconds' then
    raise exception 'Kattog még a páncélajtó zárja. Várj pár másodpercet.' using errcode = 'P0001';
  end if;

  secret := casino_rand() < 0.01;
  if secret then
    amt := 6500000000;
  else
    r := casino_rand() * 100;
    for i in 1..array_length(wts, 1) loop
      r := r - wts[i];
      if r < 0 then amt := vals[i]; exit; end if;
    end loop;
    amt := coalesce(amt, vals[1]);
  end if;

  update casino_wallets set balance = balance + amt, vault_at = now(), updated_at = now()
   where user_id = w.user_id returning * into w;
  insert into casino_rounds (user_id, game, bet, payout, detail)
    values (w.user_id, 'vault', 0, amt, jsonb_build_object('secret', secret));
  return jsonb_build_object('balance', w.balance, 'amount', amt, 'secret', secret);
end $$;

revoke all on function public.casino_vault_open() from public, anon;
grant execute on function public.casino_vault_open() to authenticated;

select 'ok' as eredmeny,
       exists (select 1 from information_schema.columns where table_name = 'casino_wallets' and column_name = 'vault_at') as vault_oszlop,
       exists (select 1 from pg_proc where proname = 'casino_vault_open') as vault_fuggveny;
