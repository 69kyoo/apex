-- =====================================================================
--  030 — 3D avatar és a hozzá tartozó kiegészítő-bolt (avatar.html,
--  hangout.html). Minden felhasználónak saját 3D karaktere van.
--
--  Ingyenes: nem (férfi/nő), bőrszín, frizura, hajszín, arcszőrzet.
--  Fizetős (coin a kaszinó-tárcából): fejfedő, arc, nyak, hát, kéz,
--  láb, aura, kísérő. A tulajdonos (profiles.is_owner) kap egy csak
--  neki járó „Tulajdonosi” kinézetet (tetoválás + óra).
--
--  Biztonság (ugyanúgy, mint a 026 Mini-énnél):
--   • A profiles.av3d oszlopot a felhasználó közvetlenül NEM írhatja, csak
--     az av3d_save függvényen át, ami minden részt ellenőriz.
--   • Az av3d_buy egy tranzakció: zárolja a tárcát, levon, rögzít.
--     Az idempotencia-kulcs (p_idem) miatt ugyanaz a vásárlás kétszer
--     nem terhelhető.
--   • Mások avatarját az av3d_get adja ki (csak a megjelenéshez szükséges
--     mezőket).
--
--  Előfeltétel: 005, 008, 026, 028 már lefutott.
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható. Ár módosítása:
--    update public.av3d_items set price = 12345 where id = 'hat:crown';
-- =====================================================================

alter table public.profiles add column if not exists av3d jsonb;
-- a felhasználó ne írhassa közvetlenül (csak av3d_save)
revoke update (av3d) on public.profiles from authenticated, anon;

create table if not exists public.av3d_items (
  id         text primary key check (id ~ '^[a-z_]+:[a-z0-9_]+$'),
  slot       text not null check (slot in ('hat','face','neck','back','hand','feet','aura','pet','look')),
  name       text not null,
  price      bigint not null default 0 check (price >= 0),
  rarity     text not null default 'rare' check (rarity in ('common','rare','epic','legendary','mythic')),
  sort       int not null default 0,
  owner_only boolean not null default false,
  active     boolean not null default true
);

insert into public.av3d_items (id, slot, name, price, rarity, sort, owner_only) values
  ('hat:neonears',      'hat',  'Neon cicafül',          45000,   'rare',      1, false),
  ('hat:tophat',        'hat',  'Mágnás cilinder',       60000,   'epic',      2, false),
  ('hat:viking',        'hat',  'Viking sisak',          90000,   'epic',      3, false),
  ('hat:horns',         'hat',  'Pokoli szarvak',       180000,   'legendary', 4, false),
  ('hat:crown',         'hat',  'Királyi korona',       250000,   'legendary', 5, false),
  ('hat:halo',          'hat',  'Glória',               400000,   'mythic',    6, false),
  ('face:shades',       'face', 'Gengszter napszemüveg', 30000,   'rare',      1, false),
  ('face:visor',        'face', 'Kiborg vizor',          80000,   'epic',      2, false),
  ('face:mask',         'face', 'Arany álarc',          200000,   'legendary', 3, false),
  ('neck:chain',        'neck', 'Arany lánc',           120000,   'epic',      1, false),
  ('back:katana',       'back', 'Szamurájkard',          70000,   'epic',      1, false),
  ('back:cape',         'back', 'Királyi palást',       150000,   'legendary', 2, false),
  ('back:jetpack',      'back', 'Jetpack',              350000,   'legendary', 3, false),
  ('back:wings_angel',  'back', 'Angyalszárny',         600000,   'mythic',    4, false),
  ('back:wings_dragon', 'back', 'Sárkányszárny',        900000,   'mythic',    5, false),
  ('hand:iron',         'hand', 'Arany pákapisztoly',    50000,   'epic',      1, false),
  ('hand:saber',        'hand', 'Lézerkard',            250000,   'legendary', 2, false),
  ('feet:rocket',       'feet', 'Rakétacsizma',         300000,   'legendary', 1, false),
  ('aura:sparkle',      'aura', 'Csillámfelhő',          40000,   'rare',      1, false),
  ('aura:fire',         'aura', 'Lángaura',             350000,   'legendary', 2, false),
  ('aura:lightning',    'aura', 'Villámaura',           500000,   'mythic',    3, false),
  ('aura:money',        'aura', 'Pénzeső',             1500000,   'mythic',    4, false),
  ('pet:duck',          'pet',  'Gumikacsa',             35000,   'rare',      1, false),
  ('pet:drone',         'pet',  'Forrasztó drón',       160000,   'legendary', 2, false),
  ('look:owner',        'look', 'Tulajdonosi kinézet',       0,   'mythic',    1, true)
on conflict (id) do update set slot = excluded.slot, name = excluded.name, sort = excluded.sort, owner_only = excluded.owner_only;

alter table public.av3d_items enable row level security;
drop policy if exists "av3d items readable" on public.av3d_items;
create policy "av3d items readable" on public.av3d_items for select to authenticated using (true);
revoke all on public.av3d_items from anon, authenticated;
grant select on public.av3d_items to authenticated;

create table if not exists public.av3d_owned (
  user_id   uuid not null references public.profiles(id) on delete cascade,
  item_id   text not null references public.av3d_items(id) on delete cascade,
  bought_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
create table if not exists public.av3d_purchases (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  item_id    text not null references public.av3d_items(id) on delete cascade,
  price      bigint not null,
  idem       uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, idem)
);
create index if not exists av3d_purchases_user_idx on public.av3d_purchases (user_id, created_at desc);
alter table public.av3d_owned enable row level security;
alter table public.av3d_purchases enable row level security;
revoke all on public.av3d_owned, public.av3d_purchases from anon, authenticated;

-- alapértelmezett avatar
create or replace function public.av3d_default()
returns jsonb language sql immutable as $$
  select jsonb_build_object('gender','m','skin','#e2ad8a','hair','short','hairColor','#6b4a2f','facial','none',
    'hat',null,'face',null,'neck',null,'back',null,'hand',null,'feet',null,'aura',null,'pet',null,'look',null);
$$;

-- bolt állapota
create or replace function public.av3d_shop()
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; p public.profiles;
begin
  w := casino_wallet_lock();
  select * into p from profiles where id = w.user_id;
  return jsonb_build_object(
    'balance', w.balance,
    'admin', public.is_admin(),
    'owner', coalesce(p.is_owner, false),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'slot', slot, 'name', name, 'price', price, 'rarity', rarity, 'owner_only', owner_only) order by slot, sort), '[]'::jsonb)
                from av3d_items where active),
    'owned', (select coalesce(jsonb_agg(item_id), '[]'::jsonb) from av3d_owned where user_id = w.user_id),
    'av', coalesce(p.av3d, av3d_default()));
end $$;

-- vásárlás (idempotens)
create or replace function public.av3d_buy(p_item text, p_idem uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; it public.av3d_items; bal bigint; prev public.av3d_purchases;
begin
  if p_idem is null then raise exception 'Hiányzó vásárlás-azonosító.'; end if;
  w := casino_wallet_lock();
  select * into prev from av3d_purchases where user_id = w.user_id and idem = p_idem;
  if prev.id is not null then
    return jsonb_build_object('balance', w.balance, 'item', prev.item_id, 'price', prev.price, 'repeat', true);
  end if;
  select * into it from av3d_items where id = p_item and active;
  if it.id is null then raise exception 'Ilyen tétel nincs a boltban.'; end if;
  if it.owner_only then raise exception 'Ez csak az oldal tulajdonosáé.'; end if;
  if it.price = 0 then raise exception 'Ez ingyenes, csak válaszd ki.'; end if;
  if public.is_admin() then raise exception 'Adminisztrátorként minden kiegészítő ingyen a tiéd, csak válaszd ki. 👑'; end if;
  if exists (select 1 from av3d_owned where user_id = w.user_id and item_id = p_item) then raise exception 'Ez már a tiéd.'; end if;
  if w.balance < it.price then raise exception 'Nincs elég coinod. Ez % coinba kerül.', it.price; end if;
  update casino_wallets set balance = balance - it.price, updated_at = now() where user_id = w.user_id returning balance into bal;
  insert into av3d_owned (user_id, item_id) values (w.user_id, p_item);
  insert into av3d_purchases (user_id, item_id, price, idem) values (w.user_id, p_item, it.price, p_idem);
  insert into casino_rounds (user_id, game, bet, payout, detail) values (w.user_id, 'av3d', it.price, 0, jsonb_build_object('item', p_item));
  return jsonb_build_object('balance', bal, 'item', p_item, 'price', it.price, 'repeat', false);
end $$;

-- mentés: az ingyenes mezők formátumát, a fizetős részek tulajdonjogát ellenőrzi
create or replace function public.av3d_save(p_av jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); adm boolean := public.is_admin(); own boolean; s text; v text; it public.av3d_items; clean jsonb;
begin
  if uid is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  if jsonb_typeof(p_av) is distinct from 'object' then raise exception 'Érvénytelen avatar.'; end if;
  select coalesce(is_owner, false) into own from profiles where id = uid;
  if coalesce(p_av->>'gender', '') not in ('m', 'f') then raise exception 'Érvénytelen nem.'; end if;
  if coalesce(p_av->>'hair', '') not in ('short','buzz','spiky','pony','bob','long','curly','bun','mohawk','bald') then raise exception 'Ismeretlen frizura.'; end if;
  if coalesce(p_av->>'facial', '') not in ('none','stubble','goatee','beard','mustache') then raise exception 'Ismeretlen arcszőrzet.'; end if;
  if coalesce(p_av->>'skin', '') !~ '^#[0-9a-fA-F]{6}$' or coalesce(p_av->>'hairColor', '') !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Érvénytelen szín.'; end if;
  clean := jsonb_build_object('gender', p_av->>'gender', 'skin', lower(p_av->>'skin'), 'hair', p_av->>'hair',
                              'hairColor', lower(p_av->>'hairColor'), 'facial', p_av->>'facial');
  foreach s in array array['hat','face','neck','back','hand','feet','aura','pet','look'] loop
    v := nullif(p_av->>s, '');
    if v is null then clean := clean || jsonb_build_object(s, null); continue; end if;
    select * into it from av3d_items where id = s || ':' || v and active;
    if it.id is null then raise exception 'Ismeretlen kiegészítő: %', s || ':' || v; end if;
    if it.owner_only and not own then raise exception 'Ez csak az oldal tulajdonosáé: %', it.name; end if;
    if not it.owner_only and it.price > 0 and not adm and not exists (select 1 from av3d_owned where user_id = uid and item_id = it.id) then
      raise exception 'Ezt még meg kell venned: %', it.name;
    end if;
    clean := clean || jsonb_build_object(s, v);
  end loop;
  update profiles set av3d = clean where id = uid;
  return clean;
end $$;

-- mások avatarja a közös térhez (csak megjelenés)
create or replace function public.av3d_get(p_ids uuid[])
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'username', username, 'display_name', display_name, 'color', color,
           'owner', coalesce(is_owner, false), 'av', coalesce(av3d, av3d_default()))), '[]'::jsonb)
    from profiles where id = any(p_ids[1:60]) and auth.uid() is not null;
$$;

revoke all on function public.av3d_shop(), public.av3d_buy(text, uuid), public.av3d_save(jsonb), public.av3d_get(uuid[]) from public, anon;
grant execute on function public.av3d_shop(), public.av3d_buy(text, uuid), public.av3d_save(jsonb), public.av3d_get(uuid[]), public.av3d_default() to authenticated;

select 'ok' as eredmeny, (select count(*) from public.av3d_items) as kiegeszitok;
