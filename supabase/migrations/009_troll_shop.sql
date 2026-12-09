-- =====================================================================
--  009 — Troll bolt
--  Bárki vehet coinért troll effektet egy másik felhasználóra.
--  Adminisztrátornak ingyenes (ugyanúgy, mint az admin panelben).
--  Védőpajzs: coinért egy ideig nem lehet téged trollkodni (az admin ezt is átüti).
--
--  Előfeltétel: 003_admin_panel.sql és 005_casino.sql már lefutott.
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható. Az árakat itt lehet később átírni:
--    update public.troll_prices set price = 500 where kind = 'bsod';
-- =====================================================================

-- ---------- Árlista ----------
create table if not exists public.troll_prices (
  kind    text primary key,
  price   int  not null check (price >= 0),
  minutes int           -- perces effekteknél ennyi ideig tart (sima felhasználónál)
);
insert into public.troll_prices (kind, price, minutes) values
  ('compliment',   50, null), ('duck',      150, null), ('airhorn',  200, null), ('quake',    200, null),
  ('barrel',      200, null), ('snow',      200, null), ('rain',     250, null), ('eyes',     250, null),
  ('medal',       250, null), ('invert',    300, null), ('tiny',     300, null), ('disco',    350, null),
  ('flip',        400, null), ('mirror',    400, null), ('slowmo',   400, null), ('gravity',  500, null),
  ('runaway',     500, null), ('popups',    500, null), ('shout',    600, null), ('matrix',   700, null),
  ('call',        800, null), ('update',    900, null), ('bsod',    1000, null),
  ('typo',        800,    2), ('cursor',    900,    5), ('comic',   1000,    5), ('caps',    1200,    5),
  ('uwu',        1200,    5), ('pirate',   1200,    5), ('yoda',    1200,    5),
  ('shield',     1500,   15), ('cleanse',   600, null)
on conflict (kind) do nothing;

alter table public.troll_prices enable row level security;
drop policy if exists "prices readable" on public.troll_prices;
create policy "prices readable" on public.troll_prices for select to authenticated using (true);
grant select on public.troll_prices to authenticated;

-- ---------- Védőpajzsok ----------
create table if not exists public.troll_shields (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  until   timestamptz not null
);
alter table public.troll_shields enable row level security;
drop policy if exists "shields readable" on public.troll_shields;
create policy "shields readable" on public.troll_shields for select to authenticated using (true);
grant select on public.troll_shields to authenticated;

-- ---------- Vásárlás ----------
-- p_kind: effekt kulcsa, vagy 'shield' (pajzs magadra), 'cleanse' (perces effektek le rólad)
-- Visszaadja: { balance, free, price }
create or replace function public.troll_buy(p_kind text, p_target uuid, p_payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  adm boolean := public.is_admin();
  pr public.troll_prices;
  w public.casino_wallets;
  pay jsonb := '{}'::jsonb;
  tgt uuid := p_target;
  bal bigint;
  me_name text; tgt_name text;
  rain_opts text[] := array['🦆','🍌','🥔','☕','🧀','💸','🐸','🔩'];
begin
  if uid is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  select * into pr from troll_prices where kind = p_kind;
  if not found then raise exception 'Ilyen trollkodás nincs a boltban.'; end if;

  -- saját magadra szóló tételek
  if p_kind in ('shield', 'cleanse') then tgt := uid;
  else
    if tgt is null then raise exception 'Válassz célpontot.'; end if;
    if tgt = uid then raise exception 'Saját magadat nem trollkodhatod. 😅'; end if;
    if not exists (select 1 from profiles where id = tgt) then raise exception 'Nincs ilyen felhasználó.'; end if;
  end if;

  if not adm and p_kind not in ('shield', 'cleanse') then
    -- pajzs
    if exists (select 1 from troll_shields where user_id = tgt and until > now()) then
      raise exception 'Neki most védőpajzsa van. 🛡️ Próbáld később.';
    end if;
    -- spam ellen: ugyanarra a célpontra 30 mp, te magad 10 mp-enként vehetsz
    if exists (select 1 from admin_events e where e.target = tgt and (e.payload->>'paid')::boolean
               and e.created_at > now() - interval '30 seconds') then
      raise exception 'Őt épp most trollkodta valaki. Várj fél percet. ⏳';
    end if;
    if exists (select 1 from admin_events e where e.created_by = uid and (e.payload->>'paid')::boolean
               and e.created_at > now() - interval '10 seconds') then
      raise exception 'Lassan a testtel! 10 másodpercenként vehetsz egyet.';
    end if;
  end if;

  -- paraméterek ellenőrzése (sima felhasználónál a perc fix)
  if p_kind = 'rain' then
    pay := jsonb_build_object('emoji', case when p_payload->>'emoji' = any(rain_opts) then p_payload->>'emoji' else '🦆' end);
  elsif p_kind = 'shout' then
    pay := jsonb_build_object('text', coalesce(nullif(left(btrim(coalesce(p_payload->>'text', '')), 40), ''), 'KÁVÉSZÜNET!'));
  elsif p_kind = 'medal' then
    pay := jsonb_build_object('name', (select coalesce(display_name, username) from profiles where id = tgt));
  elsif pr.minutes is not null then
    pay := jsonb_build_object('minutes', pr.minutes);
  end if;

  -- fizetés (admin ingyen)
  w := casino_wallet_lock();
  if not adm and pr.price > 0 then
    if w.balance < pr.price then raise exception 'Nincs elég coinod. Ez % coinba kerül.', pr.price; end if;
    update casino_wallets set balance = balance - pr.price, updated_at = now()
      where user_id = uid returning balance into bal;
    insert into casino_rounds (user_id, game, bet, payout, detail)
      values (uid, 'troll', pr.price, 0, jsonb_build_object('kind', p_kind, 'target', tgt));
  else
    bal := w.balance;
  end if;

  -- végrehajtás
  if p_kind = 'shield' then
    insert into troll_shields (user_id, until) values (uid, now() + make_interval(mins => pr.minutes))
      on conflict (user_id) do update set until = greatest(troll_shields.until, now()) + make_interval(mins => pr.minutes);
  elsif p_kind = 'cleanse' then
    insert into admin_events (kind, target, payload, created_by)
      select k, uid, jsonb_build_object('minutes', 0, 'self', true), uid
        from unnest(array['typo','cursor','comic','caps','uwu','pirate','yoda']) k;
  else
    delete from admin_events where created_at < now() - interval '3 days' and kind <> 'banner';
    insert into admin_events (kind, target, payload, created_by)
      values (p_kind, tgt, pay || jsonb_build_object('paid', true, 'price', case when adm then 0 else pr.price end), uid);
  end if;

  return jsonb_build_object('balance', bal, 'free', adm, 'price', case when adm then 0 else pr.price end,
    'shield_until', (select until from troll_shields where user_id = uid));
end $$;

-- Bolt állapota: árak, egyenleg, saját pajzs, ki védett most
create or replace function public.troll_shop()
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets;
begin
  w := casino_wallet_lock();
  return jsonb_build_object(
    'balance', w.balance,
    'admin', public.is_admin(),
    'prices', (select jsonb_object_agg(kind, jsonb_build_object('price', price, 'minutes', minutes)) from troll_prices),
    'shields', coalesce((select jsonb_object_agg(user_id, until) from troll_shields where until > now()), '{}'::jsonb));
end $$;

grant execute on function public.troll_buy(text, uuid, jsonb), public.troll_shop() to authenticated;
