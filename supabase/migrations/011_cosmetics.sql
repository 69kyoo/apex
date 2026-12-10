-- =====================================================================
--  011 — Kozmetika bolt: coinért vehető profil-kinézetek
--  Animált név, avatar-keret, animált profilháttér, jelvény, üzenet-stílus.
--  Minden tétel coinba kerül; az adminisztrátor mindent ingyen használhat.
--
--  A felhasználó a felvett kinézetet (profiles.cx_*) közvetlenül NEM írhatja,
--  csak a cosm_equip függvényen át, ami ellenőrzi, hogy megvette-e.
--
--  Előfeltétel: 005_casino.sql és 008_profile_custom.sql már lefutott.
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható. Árat később így lehet módosítani:
--    update public.cosm_items set price = 12345 where id = 'name_fire';
-- =====================================================================

-- ---------- Felvett kinézet a profilon ----------
alter table public.profiles add column if not exists cx_name   text;
alter table public.profiles add column if not exists cx_frame  text;
alter table public.profiles add column if not exists cx_banner text;
alter table public.profiles add column if not exists cx_badge  text;
alter table public.profiles add column if not exists cx_bubble text;

-- ---------- Árlista ----------
create table if not exists public.cosm_items (
  id      text primary key,
  slot    text not null check (slot in ('name','frame','banner','badge','bubble')),
  price   bigint not null check (price >= 0),
  rarity  text not null check (rarity in ('common','rare','epic','legendary','mythic')),
  sort    int not null default 0
);
insert into public.cosm_items (id, slot, price, rarity, sort) values
  -- animált nevek
  ('name_neon',      'name',     10000, 'rare',       1),
  ('name_rainbow',   'name',     15000, 'rare',       2),
  ('name_ice',       'name',     20000, 'rare',       3),
  ('name_gold',      'name',     25000, 'rare',       4),
  ('name_toxic',     'name',     30000, 'epic',       5),
  ('name_wave',      'name',     40000, 'epic',       6),
  ('name_fire',      'name',     50000, 'epic',       7),
  ('name_matrix',    'name',     60000, 'epic',       8),
  ('name_glitch',    'name',     75000, 'epic',       9),
  ('name_galaxy',    'name',    150000, 'legendary', 10),
  ('name_holo',      'name',    250000, 'legendary', 11),
  ('name_royal',     'name',    750000, 'mythic',    12),
  -- avatar-keretek
  ('frame_copper',   'frame',     5000, 'common',     1),
  ('frame_neon',     'frame',    15000, 'rare',       2),
  ('frame_rainbow',  'frame',    30000, 'rare',       3),
  ('frame_fire',     'frame',    60000, 'epic',       4),
  ('frame_electric', 'frame',    80000, 'epic',       5),
  ('frame_orbit',    'frame',   120000, 'legendary',  6),
  ('frame_galaxy',   'frame',   150000, 'legendary',  7),
  ('frame_halo',     'frame',   250000, 'legendary',  8),
  ('frame_crown',    'frame',   400000, 'mythic',     9),
  ('frame_dragon',   'frame',  1000000, 'mythic',    10),
  -- profilhátterek
  ('banner_sunset',  'banner',   10000, 'common',     1),
  ('banner_aurora',  'banner',   20000, 'rare',       2),
  ('banner_ocean',   'banner',   25000, 'rare',       3),
  ('banner_circuit', 'banner',   30000, 'rare',       4),
  ('banner_stars',   'banner',   40000, 'epic',       5),
  ('banner_synth',   'banner',   50000, 'epic',       6),
  ('banner_lava',    'banner',   75000, 'epic',       7),
  ('banner_matrix',  'banner',  100000, 'legendary',  8),
  ('banner_nebula',  'banner',  200000, 'legendary',  9),
  ('banner_gold',    'banner',  500000, 'mythic',    10),
  -- jelvények
  ('badge_duck',     'badge',     2000, 'common',     1),
  ('badge_target',   'badge',     3000, 'common',     2),
  ('badge_fire',     'badge',     3000, 'common',     3),
  ('badge_bolt',     'badge',     3000, 'common',     4),
  ('badge_alien',    'badge',     5000, 'common',     5),
  ('badge_clover',   'badge',     5000, 'common',     6),
  ('badge_moon',     'badge',     5000, 'common',     7),
  ('badge_brain',    'badge',     6000, 'common',     8),
  ('badge_skull',    'badge',     7000, 'common',     9),
  ('badge_ghost',    'badge',     8000, 'rare',      10),
  ('badge_rocket',   'badge',    10000, 'rare',      11),
  ('badge_rainbow',  'badge',    12000, 'rare',      12),
  ('badge_unicorn',  'badge',    15000, 'rare',      13),
  ('badge_diamond',  'badge',    25000, 'epic',      14),
  ('badge_dragon',   'badge',    50000, 'epic',      15),
  ('badge_trophy',   'badge',   100000, 'legendary', 16),
  ('badge_star',     'badge',   250000, 'mythic',    17),
  -- üzenet-stílusok (a saját chatüzeneteid)
  ('bubble_glow',    'bubble',   20000, 'rare',       1),
  ('bubble_frost',   'bubble',   30000, 'rare',       2),
  ('bubble_gold',    'bubble',   50000, 'epic',       3),
  ('bubble_fire',    'bubble',   60000, 'epic',       4),
  ('bubble_rainbow', 'bubble',   75000, 'legendary',  5),
  ('bubble_cosmic',  'bubble',  300000, 'mythic',     6)
on conflict (id) do nothing;

alter table public.cosm_items enable row level security;
drop policy if exists "cosm items readable" on public.cosm_items;
create policy "cosm items readable" on public.cosm_items for select to authenticated using (true);
grant select on public.cosm_items to authenticated;

-- ---------- Megvásárolt tételek ----------
create table if not exists public.cosm_owned (
  user_id   uuid not null references public.profiles(id) on delete cascade,
  item_id   text not null references public.cosm_items(id) on delete cascade,
  bought_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
alter table public.cosm_owned enable row level security;
revoke all on public.cosm_owned from anon, authenticated;

-- ---------- Bolt állapota ----------
create or replace function public.cosm_shop()
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; p public.profiles;
begin
  w := casino_wallet_lock();
  select * into p from profiles where id = w.user_id;
  return jsonb_build_object(
    'balance', w.balance,
    'admin', public.is_admin(),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'slot', slot, 'price', price, 'rarity', rarity) order by slot, sort), '[]'::jsonb) from cosm_items),
    'owned', (select coalesce(jsonb_agg(item_id), '[]'::jsonb) from cosm_owned where user_id = w.user_id),
    'equipped', jsonb_build_object('name', p.cx_name, 'frame', p.cx_frame, 'banner', p.cx_banner, 'badge', p.cx_badge, 'bubble', p.cx_bubble));
end $$;

-- ---------- Vásárlás ----------
create or replace function public.cosm_buy(p_item text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; it public.cosm_items; bal bigint;
begin
  select * into it from cosm_items where id = p_item;
  if not found then raise exception 'Ilyen tétel nincs a boltban.'; end if;
  w := casino_wallet_lock();
  if public.is_admin() then raise exception 'Adminisztrátorként minden kinézet ingyen a tiéd, csak vedd fel. 👑'; end if;
  if exists (select 1 from cosm_owned where user_id = w.user_id and item_id = p_item) then
    raise exception 'Ez már a tiéd.';
  end if;
  if w.balance < it.price then raise exception 'Nincs elég coinod. Ez % coinba kerül.', it.price; end if;
  update casino_wallets set balance = balance - it.price, updated_at = now() where user_id = w.user_id returning balance into bal;
  insert into cosm_owned (user_id, item_id) values (w.user_id, p_item);
  insert into casino_rounds (user_id, game, bet, payout, detail)
    values (w.user_id, 'cosm', it.price, 0, jsonb_build_object('item', p_item));
  return jsonb_build_object('balance', bal, 'item', p_item);
end $$;

-- ---------- Felvétel / levétel (p_item = null → levesz) ----------
create or replace function public.cosm_equip(p_slot text, p_item text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); it public.cosm_items;
begin
  if uid is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  if p_slot not in ('name','frame','banner','badge','bubble') then raise exception 'Ismeretlen kategória.'; end if;
  if p_item is not null then
    select * into it from cosm_items where id = p_item;
    if not found or it.slot <> p_slot then raise exception 'Ez a tétel nem ide való.'; end if;
    if not public.is_admin() and not exists (select 1 from cosm_owned where user_id = uid and item_id = p_item) then
      raise exception 'Ezt még meg kell venned.';
    end if;
  end if;
  update profiles set
    cx_name   = case when p_slot = 'name'   then p_item else cx_name   end,
    cx_frame  = case when p_slot = 'frame'  then p_item else cx_frame  end,
    cx_banner = case when p_slot = 'banner' then p_item else cx_banner end,
    cx_badge  = case when p_slot = 'badge'  then p_item else cx_badge  end,
    cx_bubble = case when p_slot = 'bubble' then p_item else cx_bubble end
  where id = uid;
  return jsonb_build_object('slot', p_slot, 'item', p_item);
end $$;

grant execute on function public.cosm_shop(), public.cosm_buy(text), public.cosm_equip(text, text) to authenticated;
