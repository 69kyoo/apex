-- =====================================================================
--  007 — Admin panel: coin jóváírás / levonás
--  Előfeltétel: a 003_admin_panel.sql és a 005_casino.sql már lefutott.
--
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

-- Minden felhasználó egyenlege (csak adminnak)
create or replace function public.admin_casino_balances()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return coalesce((select jsonb_object_agg(p.id, coalesce(w.balance, 1000))
    from public.profiles p left join public.casino_wallets w on w.user_id = p.id), '{}'::jsonb);
end $$;

-- Coin jóváírása (pozitív összeg) vagy levonása (negatív összeg).
-- p_user = null → mindenki kapja. Az egyenleg nem mehet 0 alá.
create or replace function public.admin_casino_give(p_user uuid, p_amount bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n int; uname text;
begin
  perform public.require_admin();
  if p_amount is null or p_amount = 0 then raise exception 'Adj meg egy összeget (negatív szám levon).'; end if;
  if abs(p_amount) > 1000000000 then raise exception 'Legfeljebb 1 000 000 000 coin adható egyszerre.'; end if;
  if p_user is not null and not exists (select 1 from public.profiles where id = p_user) then raise exception 'Nincs ilyen felhasználó.'; end if;

  insert into public.casino_wallets (user_id)
    select id from public.profiles where p_user is null or id = p_user
    on conflict (user_id) do nothing;

  with upd as (
    update public.casino_wallets
       set balance = greatest(0, balance + p_amount), updated_at = now()
     where p_user is null or user_id = p_user
     returning user_id
  )
  insert into public.casino_rounds (user_id, game, bet, payout, detail)
    select user_id, 'admin', greatest(-p_amount, 0), greatest(p_amount, 0), jsonb_build_object('by', auth.uid(), 'amount', p_amount)
      from upd;
  get diagnostics n = row_count;

  select username into uname from public.profiles where id = p_user;
  perform public.admin_note('coin', coalesce(uname, 'mindenki') || ': ' || case when p_amount > 0 then '+' else '' end || p_amount);
  return jsonb_build_object('users', n, 'balance', (select balance from public.casino_wallets where user_id = p_user));
end $$;

grant execute on function public.admin_casino_balances(), public.admin_casino_give(uuid, bigint) to authenticated;
