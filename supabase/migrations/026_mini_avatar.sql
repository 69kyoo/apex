-- =====================================================================
--  026 — Mini-én: saját, játékos figura-avatar és a hozzá tartozó bolt
--
--  A figura (profiles.mii) részekből áll: arcforma, bőrszín, szem, szemöldök,
--  orr, száj, haj, hajszín, arcszőrzet, szemüveg, fejfedő, ruha, különleges
--  effekt, háttér. Az ingyenes részek mindenkinek járnak, a többit coinért
--  lehet megvenni a kaszinó-tárcából.
--
--  Biztonság:
--   • A profiles.mii oszlopot a felhasználó közvetlenül NEM írhatja, csak a
--     mii_save függvényen át, ami ellenőrzi, hogy minden rész létezik és
--     ingyenes vagy a felhasználóé.
--   • A vásárlás (mii_buy) egy tranzakció: zárolja a tárcát, levon,
--     rögzíti a tulajdont és a vásárlást. Az idempotencia-kulcs (p_idem)
--     miatt ugyanaz a vásárlás kétszer nem terhelhető (dupla kattintás,
--     újraküldött kérés). Ugyanazt a tételt kétszer nem lehet megvenni.
--
--  Előfeltétel: 005, 008, 011, 025 már lefutott.
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható. Ár módosítása:
--    update public.mii_items set price = 12345 where id = 'hat:crown';
-- =====================================================================

alter table public.profiles add column if not exists mii jsonb;

create table if not exists public.mii_items (
  id      text primary key check (id ~ '^[a-z_]+:[a-z0-9_]+$'),
  cat     text not null check (cat in ('face','skin','eyes','brows','nose','mouth','hair','haircolor','facial','glasses','hat','outfit','special','bg')),
  name    text not null,
  price   bigint not null default 0 check (price >= 0),
  rarity  text not null default 'common' check (rarity in ('common','rare','epic','legendary','mythic')),
  sort    int not null default 0,
  active  boolean not null default true
);

insert into public.mii_items (id, cat, name, price, rarity, sort) values
  -- arcforma
  ('face:round','face','Kerek',0,'common',1), ('face:oval','face','Ovális',0,'common',2), ('face:square','face','Szögletes',0,'common',3),
  ('face:heart','face','Szív',0,'common',4), ('face:long','face','Hosszúkás',0,'common',5), ('face:bean','face','Babszem',0,'common',6),
  -- bőrszín
  ('skin:s1','skin','Porcelán',0,'common',1), ('skin:s2','skin','Világos',0,'common',2), ('skin:s3','skin','Barackos',0,'common',3),
  ('skin:s4','skin','Napbarnított',0,'common',4), ('skin:s5','skin','Olíva',0,'common',5), ('skin:s6','skin','Mogyoró',0,'common',6),
  ('skin:s7','skin','Kakaó',0,'common',7), ('skin:s8','skin','Ében',0,'common',8),
  ('skin:alien','skin','Földönkívüli',8000,'rare',9), ('skin:gold','skin','Aranyszobor',90000,'legendary',10),
  -- szem
  ('eyes:dot','eyes','Pötty',0,'common',1), ('eyes:round','eyes','Kerek',0,'common',2), ('eyes:happy','eyes','Mosolygós',0,'common',3),
  ('eyes:sleepy','eyes','Álmos',0,'common',4), ('eyes:wink','eyes','Kacsintós',0,'common',5), ('eyes:lashes','eyes','Pillás',0,'common',6),
  ('eyes:star','eyes','Csillagszem',3000,'rare',7), ('eyes:heart','eyes','Szívszem',3000,'rare',8),
  ('eyes:cyber','eyes','Kiborg',12000,'epic',9), ('eyes:galaxy','eyes','Galaxis',40000,'legendary',10),
  -- szemöldök
  ('brows:soft','brows','Lágy',0,'common',1), ('brows:bold','brows','Vastag',0,'common',2), ('brows:angry','brows','Mérges',0,'common',3),
  ('brows:raised','brows','Csodálkozó',0,'common',4), ('brows:none','brows','Nincs',0,'common',5), ('brows:uni','brows','Összenőtt',1500,'common',6),
  -- orr
  ('nose:dot','nose','Pici',0,'common',1), ('nose:button','nose','Pisze',0,'common',2), ('nose:long','nose','Hosszú',0,'common',3),
  ('nose:wide','nose','Széles',0,'common',4), ('nose:pointy','nose','Hegyes',0,'common',5), ('nose:clown','nose','Bohócorr',2500,'rare',6),
  -- száj
  ('mouth:smile','mouth','Mosoly',0,'common',1), ('mouth:grin','mouth','Vigyor',0,'common',2), ('mouth:open','mouth','Nevetés',0,'common',3),
  ('mouth:flat','mouth','Komoly',0,'common',4), ('mouth:smirk','mouth','Félmosoly',0,'common',5), ('mouth:tongue','mouth','Nyelvöltő',0,'common',6),
  ('mouth:fangs','mouth','Vámpírfog',4000,'rare',7), ('mouth:gold','mouth','Aranyfog',15000,'epic',8),
  -- haj
  ('hair:short','hair','Rövid',0,'common',1), ('hair:buzz','hair','Gépi',0,'common',2), ('hair:bob','hair','Bubifrizura',0,'common',3),
  ('hair:long','hair','Hosszú',0,'common',4), ('hair:ponytail','hair','Lófarok',0,'common',5), ('hair:curly','hair','Göndör',0,'common',6),
  ('hair:afro','hair','Afró',0,'common',7), ('hair:bald','hair','Kopasz',0,'common',8),
  ('hair:spiky','hair','Tüskés',2000,'common',9), ('hair:buns','hair','Kontyok',3000,'rare',10), ('hair:swoop','hair','Emo frufru',4000,'rare',11),
  ('hair:mohawk','hair','Irokéz',5000,'rare',12), ('hair:pompadour','hair','Rockabilly',8000,'epic',13), ('hair:flame','hair','Lánghaj',60000,'legendary',14),
  -- hajszín
  ('haircolor:black','haircolor','Fekete',0,'common',1), ('haircolor:brown','haircolor','Barna',0,'common',2), ('haircolor:chestnut','haircolor','Gesztenye',0,'common',3),
  ('haircolor:blonde','haircolor','Szőke',0,'common',4), ('haircolor:ginger','haircolor','Vörös',0,'common',5), ('haircolor:gray','haircolor','Ősz',0,'common',6),
  ('haircolor:white','haircolor','Fehér',0,'common',7),
  ('haircolor:pink','haircolor','Rózsaszín',2000,'common',8), ('haircolor:blue','haircolor','Kék',2000,'common',9), ('haircolor:purple','haircolor','Lila',2000,'common',10),
  ('haircolor:neon','haircolor','Neonzöld',5000,'rare',11), ('haircolor:rainbow','haircolor','Szivárvány',25000,'epic',12), ('haircolor:gold','haircolor','Színarany',50000,'legendary',13),
  -- arcszőrzet
  ('facial:none','facial','Nincs',0,'common',1), ('facial:stubble','facial','Borosta',0,'common',2), ('facial:mustache','facial','Bajusz',0,'common',3),
  ('facial:goatee','facial','Kecskeszakáll',0,'common',4), ('facial:beard','facial','Szakáll',0,'common',5), ('facial:handlebar','facial','Pödrött bajusz',3000,'rare',6),
  -- szemüveg
  ('glasses:none','glasses','Nincs',0,'common',1), ('glasses:round','glasses','Kerek keret',0,'common',2), ('glasses:square','glasses','Szögletes keret',0,'common',3),
  ('glasses:safety','glasses','Védőszemüveg',0,'common',4), ('glasses:sun','glasses','Napszemüveg',2500,'common',5), ('glasses:monocle','glasses','Monokli',6000,'rare',6),
  ('glasses:star','glasses','Sztárszemüveg',8000,'epic',7), ('glasses:vr','glasses','VR szemüveg',15000,'epic',8),
  -- fejfedő
  ('hat:none','hat','Nincs',0,'common',1), ('hat:hardhat','hat','Védősisak',0,'common',2), ('hat:cap','hat','Baseball sapka',1500,'common',3),
  ('hat:beanie','hat','Kötött sapka',1500,'common',4), ('hat:party','hat','Partisapka',3000,'common',5), ('hat:headphones','hat','Fejhallgató',6000,'rare',6),
  ('hat:cowboy','hat','Cowboy kalap',8000,'rare',7), ('hat:tophat','hat','Cilinder',10000,'rare',8), ('hat:wizard','hat','Varázslósüveg',20000,'epic',9),
  ('hat:crown','hat','Korona',150000,'legendary',10),
  -- ruha
  ('outfit:tee','outfit','Póló',0,'common',1), ('outfit:hoodie','outfit','Kapucnis',0,'common',2), ('outfit:overall','outfit','Munkaruha',0,'common',3),
  ('outfit:shirt','outfit','Galléros ing',0,'common',4), ('outfit:vest','outfit','Láthatósági mellény',0,'common',5),
  ('outfit:hawaii','outfit','Hawaii ing',6000,'rare',6), ('outfit:suit','outfit','Öltöny',12000,'rare',7), ('outfit:tux','outfit','Szmoking',30000,'epic',8),
  ('outfit:cape','outfit','Szuperhős köpeny',45000,'epic',9), ('outfit:armor','outfit','Lovagi páncél',80000,'legendary',10),
  -- különleges effekt
  ('special:none','special','Nincs',0,'common',1), ('special:sparkle','special','Csillámpor',10000,'rare',2), ('special:horns','special','Ördögszarv',20000,'epic',3),
  ('special:halo','special','Glória',25000,'epic',4), ('special:aura','special','Neon aura',40000,'epic',5), ('special:fire','special','Lángoló aura',120000,'legendary',6),
  ('special:coins','special','Keringő coinok',250000,'mythic',7),
  -- háttér
  ('bg:sky','bg','Égkék',0,'common',1), ('bg:mint','bg','Menta',0,'common',2), ('bg:peach','bg','Barack',0,'common',3),
  ('bg:night','bg','Éjszaka',3000,'common',4), ('bg:casino','bg','Kaszinó',5000,'rare',5), ('bg:galaxy','bg','Galaxis',20000,'epic',6)
on conflict (id) do update set cat = excluded.cat, name = excluded.name, sort = excluded.sort;

alter table public.mii_items enable row level security;
drop policy if exists "mii items readable" on public.mii_items;
create policy "mii items readable" on public.mii_items for select to authenticated using (true);
revoke all on public.mii_items from anon, authenticated;
grant select on public.mii_items to authenticated;

create table if not exists public.mii_owned (
  user_id   uuid not null references public.profiles(id) on delete cascade,
  item_id   text not null references public.mii_items(id) on delete cascade,
  bought_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
create table if not exists public.mii_purchases (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  item_id    text not null references public.mii_items(id) on delete cascade,
  price      bigint not null,
  idem       uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, idem)
);
create index if not exists mii_purchases_user_idx on public.mii_purchases (user_id, created_at desc);
alter table public.mii_owned enable row level security;
alter table public.mii_purchases enable row level security;
revoke all on public.mii_owned, public.mii_purchases from anon, authenticated;

-- alapértelmezett figura (a felhasználó szín-oszlopából kap ruhaszínt)
create or replace function public.mii_default(p_color text)
returns jsonb language sql immutable as $$
  select jsonb_build_object('face','round','skin','s3','eyes','round','eyeColor','#2b2b33','brows','soft','nose','button','mouth','smile',
    'hair','short','haircolor','brown','facial','none','glasses','none','hat','none','outfit','tee','outfitColor', coalesce(p_color, '#7c5cff'),
    'special','none','bg','sky','use', false);
$$;

-- bolt állapota
create or replace function public.mii_shop()
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; p public.profiles;
begin
  w := casino_wallet_lock();
  select * into p from profiles where id = w.user_id;
  return jsonb_build_object(
    'balance', w.balance,
    'admin', public.is_admin(),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'cat', cat, 'name', name, 'price', price, 'rarity', rarity) order by cat, sort), '[]'::jsonb)
                from mii_items where active),
    'owned', (select coalesce(jsonb_agg(item_id), '[]'::jsonb) from mii_owned where user_id = w.user_id),
    'mii', coalesce(p.mii, mii_default(p.color)),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('item', item_id, 'price', price, 'at', created_at) order by created_at desc), '[]'::jsonb)
                  from (select * from mii_purchases where user_id = w.user_id order by created_at desc limit 30) h));
end $$;

-- vásárlás (idempotens: ugyanazzal a p_idem kulccsal másodszor nem terhel)
create or replace function public.mii_buy(p_item text, p_idem uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; it public.mii_items; bal bigint; prev public.mii_purchases;
begin
  if p_idem is null then raise exception 'Hiányzó vásárlás-azonosító.'; end if;
  w := casino_wallet_lock();   -- a tárca zárolása sorba rendezi az egyidejű vásárlásokat
  select * into prev from mii_purchases where user_id = w.user_id and idem = p_idem;
  if prev.id is not null then
    return jsonb_build_object('balance', w.balance, 'item', prev.item_id, 'price', prev.price, 'repeat', true);
  end if;
  select * into it from mii_items where id = p_item and active;
  if it.id is null then raise exception 'Ilyen tétel nincs a boltban.'; end if;
  if it.price = 0 then raise exception 'Ez ingyenes, csak válaszd ki.'; end if;
  if public.is_admin() then raise exception 'Adminisztrátorként minden rész ingyen a tiéd, csak válaszd ki. 👑'; end if;
  if exists (select 1 from mii_owned where user_id = w.user_id and item_id = p_item) then raise exception 'Ez már a tiéd.'; end if;
  if w.balance < it.price then raise exception 'Nincs elég coinod. Ez % coinba kerül.', it.price; end if;
  update casino_wallets set balance = balance - it.price, updated_at = now() where user_id = w.user_id returning balance into bal;
  insert into mii_owned (user_id, item_id) values (w.user_id, p_item);
  insert into mii_purchases (user_id, item_id, price, idem) values (w.user_id, p_item, it.price, p_idem);
  insert into casino_rounds (user_id, game, bet, payout, detail) values (w.user_id, 'mii', it.price, 0, jsonb_build_object('item', p_item));
  return jsonb_build_object('balance', bal, 'item', p_item, 'price', it.price, 'repeat', false);
end $$;

-- figura mentése: minden résznek léteznie kell, és ingyenesnek vagy a felhasználóénak
create or replace function public.mii_save(p_mii jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c text; v text; it public.mii_items; clean jsonb := '{}'::jsonb; adm boolean := public.is_admin(); col text;
begin
  if uid is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  if jsonb_typeof(p_mii) is distinct from 'object' then raise exception 'Érvénytelen figura.'; end if;
  foreach c in array array['face','skin','eyes','brows','nose','mouth','hair','haircolor','facial','glasses','hat','outfit','special','bg'] loop
    v := p_mii ->> c;
    if v is null then raise exception 'Hiányzik: %', c; end if;
    select * into it from mii_items where id = c || ':' || v;
    if it.id is null then raise exception 'Ismeretlen rész: %', c || ':' || v; end if;
    if it.price > 0 and not adm and not exists (select 1 from mii_owned where user_id = uid and item_id = it.id) then
      raise exception 'Ezt még meg kell venned: %', it.name;
    end if;
    clean := clean || jsonb_build_object(c, v);
  end loop;
  foreach col in array array['eyeColor','outfitColor'] loop
    v := p_mii ->> col;
    if v is null or v !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Érvénytelen szín.'; end if;
    clean := clean || jsonb_build_object(col, lower(v));
  end loop;
  clean := clean || jsonb_build_object('use', coalesce((p_mii ->> 'use')::boolean, false));
  update profiles set mii = clean where id = uid;
  return clean;
end $$;

revoke all on function public.mii_shop(), public.mii_buy(text, uuid), public.mii_save(jsonb) from public, anon;
grant execute on function public.mii_shop(), public.mii_buy(text, uuid), public.mii_save(jsonb), public.mii_default(text) to authenticated;

-- a kaszinó előzményeiben is látszódjon
select 'ok' as eredmeny, (select count(*) from public.mii_items) as reszek, (select count(*) from public.mii_items where price = 0) as ingyenes;
