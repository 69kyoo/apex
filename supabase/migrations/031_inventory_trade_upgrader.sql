-- =====================================================================
--  031 — Leltár (tárgy-példányok), csere két játékos között, Upgrader,
--  napi karácsonyi ajándék, új tárgyak (karácsonyi kiegészítők, aurák,
--  emote-ok, táncok).
--
--  • Minden megszerzett tárgy egy PÉLDÁNY a public.inv táblában (több is
--    lehet ugyanabból). Ami eddig az av3d_owned-ban volt, átkerül ide.
--  • Csere: trade_open → mindkét fél ajánl (coin + tárgyak) → mindkettő
--    elfogadja ugyanazt a változatot (ver) → egy tranzakcióban cserél.
--    Bármelyik ajánlat-módosítás törli mindkét elfogadást.
--  • Upgrader: coin és/vagy tárgyak értékét teszed fel egy drágább tárgyra
--    vagy egy coin-szorzóra. Esély = 0,94 × bemenet / cél. Vesztésnél nő a
--    Szerencsemérő; ha megtelt (10), a következő próbálkozás esélye ×1,2.
--  • Karácsonyi tárgyak (shop = false): csak ajándékdobozból, Upgraderből
--    vagy cserével szerezhetők — ezért érdemes játszani.
--
--  Előfeltétel: 005, 019, 030 lefutott.
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

-- ---------------------------------------------------------------- katalógus
alter table public.av3d_items drop constraint if exists av3d_items_slot_check;
alter table public.av3d_items add constraint av3d_items_slot_check
  check (slot in ('hat','face','neck','back','hand','feet','aura','pet','look','emote','dance'));
alter table public.av3d_items add column if not exists shop boolean not null default true;      -- boltban megvehető
alter table public.av3d_items add column if not exists tradable boolean not null default true;  -- cserélhető / upgradelhető

insert into public.av3d_items (id, slot, name, price, rarity, sort, owner_only, shop) values
  -- karácsonyi kizárólagos tárgyak (ajándékdoboz, Upgrader, csere)
  ('hat:elf',          'hat',   'Manósapka',              12000, 'common',    10, false, false),
  ('neck:scarf',       'neck',  'Kötött sál',             15000, 'common',     2, false, false),
  ('hat:santa',        'hat',   'Mikulássapka',           28000, 'rare',      11, false, false),
  ('hand:candycane',   'hand',  'Óriás cukorbot',         32000, 'rare',       3, false, false),
  ('hat:antlers',      'hat',   'Rénszarvas-agancs',      75000, 'epic',      12, false, false),
  ('back:giftsack',    'back',  'Mikulás zsákja',         95000, 'epic',       6, false, false),
  ('pet:snowman',      'pet',   'Hóember kísérő',        140000, 'epic',       3, false, false),
  ('dance:jingle',     'dance', 'Csengő-tánc',           320000, 'legendary', 20, false, false),
  ('aura:aurora',      'aura',  'Északi fény',          1200000, 'mythic',    10, false, false),
  -- új aurák a boltban
  ('aura:snow',        'aura',  'Hóesés',                 50000, 'rare',       5, false, true),
  ('aura:hearts',      'aura',  'Szívecskék',            140000, 'epic',       6, false, true),
  ('aura:galaxy',      'aura',  'Galaxis',               450000, 'legendary',  7, false, true),
  -- emote-ok
  ('emote:wave',       'emote', 'Integetés',               6000, 'common',     1, false, true),
  ('emote:clap',       'emote', 'Taps',                    8000, 'common',     2, false, true),
  ('emote:salute',     'emote', 'Tisztelgés',             10000, 'common',     3, false, true),
  ('emote:bow',        'emote', 'Meghajlás',              14000, 'rare',       4, false, true),
  ('emote:cheer',      'emote', 'Ujjongás',               18000, 'rare',       5, false, true),
  ('emote:heart',      'emote', 'Szív a kézzel',          24000, 'rare',       6, false, true),
  ('emote:facepalm',   'emote', 'Facepalm',               30000, 'epic',       7, false, true),
  -- táncok
  ('dance:bounce',     'dance', 'Hip-hop ringatózás',     35000, 'rare',       1, false, true),
  ('dance:disco',      'dance', 'Diszkóláz',              55000, 'epic',       2, false, true),
  ('dance:robot',      'dance', 'Robot',                  80000, 'epic',       3, false, true),
  ('dance:floss',      'dance', 'Floss',                 120000, 'legendary',  4, false, true),
  ('dance:jacks',      'dance', 'Terpeszugrás',           40000, 'rare',       5, false, true)
on conflict (id) do update set slot = excluded.slot, name = excluded.name, sort = excluded.sort,
  owner_only = excluded.owner_only, shop = excluded.shop, rarity = excluded.rarity;
update public.av3d_items set tradable = false where owner_only;

-- ---------------------------------------------------------------- leltár
create table if not exists public.inv (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  item_id    text not null references public.av3d_items(id) on delete cascade,
  origin     text not null default 'shop',
  created_at timestamptz not null default now()
);
create index if not exists inv_user_idx on public.inv (user_id, item_id);
alter table public.inv enable row level security;
revoke all on public.inv from anon, authenticated;

-- eddigi vásárlások → példányok (csak ami még nincs meg)
insert into public.inv (user_id, item_id, origin, created_at)
select o.user_id, o.item_id, 'shop', o.bought_at from public.av3d_owned o
 where not exists (select 1 from public.inv i where i.user_id = o.user_id and i.item_id = o.item_id);

-- Szerencsemérő, ajándékdoboz, statisztika
create table if not exists public.upg_state (
  user_id  uuid primary key references public.profiles(id) on delete cascade,
  pity     int not null default 0,
  gift_at  timestamptz,
  rolls    int not null default 0,
  wins     int not null default 0,
  best     bigint not null default 0
);
create table if not exists public.upg_rolls (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  in_value   bigint not null,
  target     text,
  out_value  bigint not null,
  chance     numeric not null,
  roll       numeric not null,
  win        boolean not null,
  idem       uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, idem)
);
create index if not exists upg_rolls_recent_idx on public.upg_rolls (created_at desc);
alter table public.upg_state enable row level security;
alter table public.upg_rolls enable row level security;
revoke all on public.upg_state, public.upg_rolls from anon, authenticated;

-- cserék
create table if not exists public.trades (
  id         bigint generated always as identity primary key,
  a          uuid not null references public.profiles(id) on delete cascade,
  b          uuid not null references public.profiles(id) on delete cascade,
  a_coins    bigint not null default 0 check (a_coins >= 0),
  b_coins    bigint not null default 0 check (b_coins >= 0),
  a_items    bigint[] not null default '{}',
  b_items    bigint[] not null default '{}',
  a_ok       boolean not null default false,
  b_ok       boolean not null default false,
  ver        int not null default 0,
  status     text not null default 'open' check (status in ('open','done','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists trades_open_idx on public.trades (status, b, a);
alter table public.trades enable row level security;
revoke all on public.trades from anon, authenticated;

-- ---------------------------------------------------------------- segédek
-- egy tárgy-példány leírása
create or replace function public.inv_view(p_id bigint)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', i.id, 'item', i.item_id, 'name', t.name, 'slot', t.slot, 'rarity', t.rarity,
                            'value', t.price, 'tradable', t.tradable)
    from inv i join av3d_items t on t.id = i.item_id where i.id = p_id;
$$;

-- ha valakinél már nincs meg a felvett kiegészítő, levesszük róla
create or replace function public.av3d_fix_equipped(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare av jsonb; s text; v text;
begin
  select av3d into av from profiles where id = p_user;
  if av is null then return; end if;
  foreach s in array array['hat','face','neck','back','hand','feet','aura','pet'] loop
    v := nullif(av->>s, '');
    if v is not null and exists (select 1 from av3d_items where id = s || ':' || v and price > 0 and not owner_only)
       and not exists (select 1 from inv where user_id = p_user and item_id = s || ':' || v) then
      av := av || jsonb_build_object(s, null);
    end if;
  end loop;
  update profiles set av3d = av where id = p_user;
end $$;

-- ---------------------------------------------------------------- bolt (030 felülírva)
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
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'slot', slot, 'name', name, 'price', price, 'rarity', rarity,
                     'owner_only', owner_only, 'shop', shop, 'tradable', tradable) order by slot, sort), '[]'::jsonb)
                from av3d_items where active),
    'owned', (select coalesce(jsonb_agg(distinct item_id), '[]'::jsonb) from inv where user_id = w.user_id),
    'counts', (select coalesce(jsonb_object_agg(item_id, n), '{}'::jsonb) from (select item_id, count(*) n from inv where user_id = w.user_id group by item_id) c),
    'av', coalesce(p.av3d, av3d_default()));
end $$;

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
  if not it.shop then raise exception 'Ez a tárgy nem kapható a boltban: ajándékdobozból, az Upgraderben vagy cserével szerezheted meg. 🎁'; end if;
  if it.price = 0 then raise exception 'Ez ingyenes, csak válaszd ki.'; end if;
  if public.is_admin() then raise exception 'Adminisztrátorként minden kiegészítő ingyen a tiéd, csak válaszd ki. 👑'; end if;
  if exists (select 1 from inv where user_id = w.user_id and item_id = p_item) then raise exception 'Ez már a tiéd.'; end if;
  if w.balance < it.price then raise exception 'Nincs elég coinod. Ez % coinba kerül.', it.price; end if;
  update casino_wallets set balance = balance - it.price, updated_at = now() where user_id = w.user_id returning balance into bal;
  insert into inv (user_id, item_id, origin) values (w.user_id, p_item, 'shop');
  insert into av3d_owned (user_id, item_id) values (w.user_id, p_item) on conflict do nothing;
  insert into av3d_purchases (user_id, item_id, price, idem) values (w.user_id, p_item, it.price, p_idem);
  insert into casino_rounds (user_id, game, bet, payout, detail) values (w.user_id, 'av3d', it.price, 0, jsonb_build_object('item', p_item));
  return jsonb_build_object('balance', bal, 'item', p_item, 'price', it.price, 'repeat', false);
end $$;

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
    if not it.owner_only and it.price > 0 and not adm and not exists (select 1 from inv where user_id = uid and item_id = it.id) then
      raise exception 'Ez nincs meg neked: %', it.name;
    end if;
    clean := clean || jsonb_build_object(s, v);
  end loop;
  update profiles set av3d = clean where id = uid;
  return clean;
end $$;

-- ---------------------------------------------------------------- leltár
create or replace function public.inv_list()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); st public.upg_state; w public.casino_wallets;
begin
  if uid is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  w := casino_wallet_lock();
  insert into upg_state (user_id) values (uid) on conflict do nothing;
  select * into st from upg_state where user_id = uid;
  return jsonb_build_object(
    'balance', w.balance,
    'admin', public.is_admin(),
    'pity', st.pity, 'rolls', st.rolls, 'wins', st.wins, 'best', st.best,
    'gift_next', case when st.gift_at is null or st.gift_at < now() - interval '20 hours' then null else st.gift_at + interval '20 hours' end,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'item', i.item_id, 'name', t.name, 'slot', t.slot, 'rarity', t.rarity,
                     'value', t.price, 'tradable', t.tradable, 'origin', i.origin) order by t.price desc, i.id), '[]'::jsonb)
                from inv i join av3d_items t on t.id = i.item_id where i.user_id = uid),
    'catalog', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slot', slot, 'rarity', rarity, 'value', price, 'shop', shop) order by price), '[]'::jsonb)
                from av3d_items where active and tradable and price > 0),
    'av', (select av3d from profiles where id = uid));
end $$;

-- gyors eladás: a tárgy értékének 70%-a
create or replace function public.inv_sell(p_ids bigint[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); w public.casino_wallets; total bigint; n int; bal bigint;
begin
  if uid is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  if p_ids is null or cardinality(p_ids) = 0 then raise exception 'Válassz ki legalább egy tárgyat.'; end if;
  if cardinality(p_ids) > 50 then raise exception 'Egyszerre legfeljebb 50 tárgyat adhatsz el.'; end if;
  w := casino_wallet_lock();
  select count(*), coalesce(sum(floor(t.price * 0.7)), 0) into n, total
    from inv i join av3d_items t on t.id = i.item_id where i.id = any(p_ids) and i.user_id = uid and t.tradable;
  if n <> cardinality(array(select distinct unnest(p_ids))) then raise exception 'Valamelyik tárgy nincs meg neked (vagy nem eladható).'; end if;
  if exists (select 1 from trades where status = 'open' and ((a = uid and a_items && p_ids) or (b = uid and b_items && p_ids))) then
    raise exception 'Ez a tárgy épp egy cserében szerepel.';
  end if;
  delete from inv where id = any(p_ids) and user_id = uid;
  update casino_wallets set balance = balance + total, updated_at = now() where user_id = uid returning balance into bal;
  insert into casino_rounds (user_id, game, bet, payout, detail) values (uid, 'inv_sell', 0, total, jsonb_build_object('n', n));
  perform av3d_fix_equipped(uid);
  return jsonb_build_object('balance', bal, 'gain', total, 'sold', n);
end $$;

-- napi karácsonyi ajándékdoboz (20 óránként)
create or replace function public.gift_open()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); st public.upg_state; w public.casino_wallets; r numeric := random(); pick text; coins bigint := 0; nid bigint; bal bigint;
begin
  if uid is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  w := casino_wallet_lock();
  insert into upg_state (user_id) values (uid) on conflict do nothing;
  select * into st from upg_state where user_id = uid for update;
  if st.gift_at is not null and st.gift_at > now() - interval '20 hours' then
    raise exception 'A következő ajándékot ekkor nyithatod: %', to_char((st.gift_at + interval '20 hours') at time zone 'Europe/Budapest', 'HH24:MI');
  end if;
  -- esélyek: 30% coin, 34% gyakori, 22% ritka, 10% epikus, 3,5% legendás, 0,5% mitikus
  if r < .30 then coins := (2000 + floor(random() * 6) * 1000)::bigint;
  else
    select id into pick from av3d_items
     where active and tradable and price > 0 and (not shop or slot in ('emote','dance'))
       and rarity =case when r < .64 then 'common' when r < .86 then 'rare' when r < .96 then 'epic' when r < .995 then 'legendary' else 'mythic' end
     order by random() limit 1;
    if pick is null then
      select id into pick from av3d_items where active and tradable and price > 0 and price <= 40000 order by random() limit 1;
    end if;
  end if;
  update upg_state set gift_at = now() where user_id = uid;
  if pick is not null then
    insert into inv (user_id, item_id, origin) values (uid, pick, 'gift') returning id into nid;
    bal := w.balance;
  else
    update casino_wallets set balance = balance + coins, updated_at = now() where user_id = uid returning balance into bal;
    insert into casino_rounds (user_id, game, bet, payout, detail) values (uid, 'gift', 0, coins, null);
  end if;
  return jsonb_build_object('balance', bal, 'coins', coins, 'item', case when nid is null then null else inv_view(nid) end,
                            'gift_next', now() + interval '20 hours');
end $$;

-- ---------------------------------------------------------------- Upgrader
create or replace function public.upg_roll(p_coins bigint, p_items bigint[], p_target text, p_mult numeric, p_idem uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); w public.casino_wallets; st public.upg_state; prev public.upg_rolls;
  items bigint[] := coalesce(p_items, '{}'); coins bigint := coalesce(p_coins, 0);
  n int; ivalue bigint; v bigint; tgt public.av3d_items; tv bigint; ch numeric; boost boolean; r numeric; won boolean;
  rig text := casino_rig_mode(); bal bigint; nid bigint; pay bigint := 0;
begin
  if uid is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  if p_idem is null then raise exception 'Hiányzó azonosító.'; end if;
  w := casino_wallet_lock();
  select * into prev from upg_rolls where user_id = uid and idem = p_idem;
  if prev.id is not null then raise exception 'Ez a próbálkozás már lefutott.'; end if;
  if coins < 0 then raise exception 'Érvénytelen összeg.'; end if;
  if cardinality(items) > 10 then raise exception 'Legfeljebb 10 tárgyat tehetsz fel egyszerre.'; end if;
  if cardinality(items) <> cardinality(array(select distinct unnest(items))) then raise exception 'Egy tárgyat csak egyszer tehetsz fel.'; end if;
  select count(*), coalesce(sum(t.price), 0) into n, ivalue
    from inv i join av3d_items t on t.id = i.item_id where i.id = any(items) and i.user_id = uid and t.tradable;
  if n <> cardinality(items) then raise exception 'Valamelyik tárgy nincs meg neked.'; end if;
  if exists (select 1 from trades where status = 'open' and ((a = uid and a_items && items) or (b = uid and b_items && items))) then
    raise exception 'Valamelyik tárgy épp egy cserében szerepel.';
  end if;
  if coins > w.balance then raise exception 'Nincs elég coinod.'; end if;
  v := coins + ivalue;
  if v < 100 then raise exception 'Legalább 100 coin értéket tegyél fel.'; end if;

  if p_target is not null then
    select * into tgt from av3d_items where id = p_target and active and tradable and price > 0;
    if tgt.id is null then raise exception 'Ez a tárgy nem lehet cél.'; end if;
    tv := tgt.price;
  else
    if p_mult is null or p_mult < 1.2 or p_mult > 100 then raise exception 'A szorzó 1,2× és 100× között lehet.'; end if;
    tv := floor(v * p_mult);
  end if;
  ch := 0.94 * v / tv;
  if ch > 0.80 then raise exception 'Túl kicsi a különbség: válassz értékesebb célt (legfeljebb 80%% esély).'; end if;
  if ch < 0.005 then raise exception 'Túl nagy ugrás: legalább 0,5%% esély kell.'; end if;

  insert into upg_state (user_id) values (uid) on conflict do nothing;
  select * into st from upg_state where user_id = uid for update;
  boost := st.pity >= 10;
  if boost then ch := least(0.85, ch * 1.2); end if;
  r := random();
  won := r < ch;
  if rig = 'win' then won := true; r := ch * random(); elsif rig = 'lose' then won := false; r := ch + (1 - ch) * random(); end if;

  -- a bemenet elfogy
  delete from inv where id = any(items) and user_id = uid;
  update casino_wallets set balance = balance - coins, wagered = wagered + v, updated_at = now() where user_id = uid;
  if won then
    if tgt.id is not null then insert into inv (user_id, item_id, origin) values (uid, tgt.id, 'upgrader') returning id into nid;
    else pay := tv; update casino_wallets set balance = balance + pay, won_total = won_total + greatest(pay - v, 0) where user_id = uid; end if;
  end if;
  select balance into bal from casino_wallets where user_id = uid;
  update upg_state set pity = case when won or boost then 0 else least(10, pity + 1) end,
                       rolls = rolls + 1, wins = wins + (case when won then 1 else 0 end),
                       best = greatest(best, case when won then tv else 0 end)
   where user_id = uid returning * into st;
  insert into upg_rolls (user_id, in_value, target, out_value, chance, roll, win, idem) values (uid, v, tgt.id, tv, ch, r, won, p_idem);
  insert into casino_rounds (user_id, game, bet, payout, detail) values (uid, 'upgrader', v, case when won then tv else 0 end,
    jsonb_build_object('target', tgt.id, 'chance', round(ch, 4)));
  perform av3d_fix_equipped(uid);
  return jsonb_build_object('win', won, 'chance', ch, 'roll', r, 'boost', boost, 'pity', st.pity, 'balance', bal,
    'value', v, 'target_value', tv, 'payout', pay, 'item', case when nid is null then null else inv_view(nid) end);
end $$;

-- legutóbbi nagy upgradek (mindenkié, a lobbiba)
create or replace function public.upg_feed()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'at' desc), '[]'::jsonb) from (
    select jsonb_build_object('who', coalesce(p.display_name, p.username), 'target', r.target, 'name', t.name, 'rarity', t.rarity,
                              'value', r.out_value, 'chance', round(r.chance, 4), 'at', r.created_at) x
      from upg_rolls r join profiles p on p.id = r.user_id left join av3d_items t on t.id = r.target
     where r.win and auth.uid() is not null
     order by r.created_at desc limit 12) q;
$$;

-- ---------------------------------------------------------------- csere
create or replace function public.trade_view(t public.trades)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', t.id, 'a', t.a, 'b', t.b, 'ver', t.ver, 'status', t.status,
    'a_name', (select coalesce(display_name, username) from profiles where id = t.a),
    'b_name', (select coalesce(display_name, username) from profiles where id = t.b),
    'a_coins', t.a_coins, 'b_coins', t.b_coins, 'a_ok', t.a_ok, 'b_ok', t.b_ok,
    'a_items', (select coalesce(jsonb_agg(inv_view(x)), '[]'::jsonb) from unnest(t.a_items) x),
    'b_items', (select coalesce(jsonb_agg(inv_view(x)), '[]'::jsonb) from unnest(t.b_items) x),
    'updated_at', t.updated_at);
$$;

create or replace function public.trade_open(p_with uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t public.trades;
begin
  if uid is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  if p_with is null or p_with = uid then raise exception 'Magaddal nem cserélhetsz.'; end if;
  if not exists (select 1 from profiles where id = p_with) then raise exception 'Nincs ilyen játékos.'; end if;
  -- ha a másik már kezdeményezett velem, abba lépünk be
  select * into t from trades where status = 'open' and a = p_with and b = uid order by id desc limit 1;
  if t.id is not null then return trade_view(t); end if;
  update trades set status = 'cancelled', updated_at = now() where status = 'open' and (a = uid or b = uid);
  insert into trades (a, b) values (uid, p_with) returning * into t;
  return trade_view(t);
end $$;

create or replace function public.trade_get(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t public.trades;
begin
  select * into t from trades where id = p_id and (a = uid or b = uid);
  if t.id is null then raise exception 'Nincs ilyen csere.'; end if;
  if t.status = 'open' and t.updated_at < now() - interval '15 minutes' then
    update trades set status = 'cancelled', updated_at = now() where id = t.id returning * into t;
  end if;
  return trade_view(t);
end $$;

-- nekem szóló, még nyitott kérések
create or replace function public.trade_incoming()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'from', t.a, 'name', coalesce(p.display_name, p.username)) order by t.id desc), '[]'::jsonb)
    from trades t join profiles p on p.id = t.a
   where t.b = auth.uid() and t.status = 'open' and t.updated_at > now() - interval '15 minutes';
$$;

create or replace function public.trade_offer(p_id bigint, p_coins bigint, p_items bigint[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t public.trades; items bigint[] := coalesce(p_items, '{}'); n int; bal bigint;
begin
  select * into t from trades where id = p_id and (a = uid or b = uid) for update;
  if t.id is null then raise exception 'Nincs ilyen csere.'; end if;
  if t.status <> 'open' then raise exception 'Ez a csere már lezárult.'; end if;
  if coalesce(p_coins, 0) < 0 then raise exception 'Érvénytelen összeg.'; end if;
  if cardinality(items) > 12 then raise exception 'Legfeljebb 12 tárgyat ajánlhatsz.'; end if;
  if cardinality(items) <> cardinality(array(select distinct unnest(items))) then raise exception 'Egy tárgy csak egyszer szerepelhet.'; end if;
  select count(*) into n from inv i join av3d_items it on it.id = i.item_id where i.id = any(items) and i.user_id = uid and it.tradable;
  if n <> cardinality(items) then raise exception 'Valamelyik tárgy nincs meg neked (vagy nem cserélhető).'; end if;
  select balance into bal from casino_wallets where user_id = uid;
  if coalesce(p_coins, 0) > coalesce(bal, 0) then raise exception 'Nincs ennyi coinod.'; end if;
  if t.a = uid then update trades set a_coins = coalesce(p_coins, 0), a_items = items, a_ok = false, b_ok = false, ver = ver + 1, updated_at = now() where id = t.id returning * into t;
  else update trades set b_coins = coalesce(p_coins, 0), b_items = items, a_ok = false, b_ok = false, ver = ver + 1, updated_at = now() where id = t.id returning * into t; end if;
  return trade_view(t);
end $$;

create or replace function public.trade_cancel(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t public.trades;
begin
  update trades set status = 'cancelled', updated_at = now() where id = p_id and (a = uid or b = uid) and status = 'open' returning * into t;
  if t.id is null then select * into t from trades where id = p_id and (a = uid or b = uid); end if;
  if t.id is null then raise exception 'Nincs ilyen csere.'; end if;
  return trade_view(t);
end $$;

create or replace function public.trade_accept(p_id bigint, p_ver int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t public.trades; ba bigint; bb bigint; n int;
begin
  select * into t from trades where id = p_id and (a = uid or b = uid) for update;
  if t.id is null then raise exception 'Nincs ilyen csere.'; end if;
  if t.status <> 'open' then raise exception 'Ez a csere már lezárult.'; end if;
  if t.ver <> p_ver then raise exception 'Az ajánlat közben megváltozott — nézd át újra.'; end if;
  if t.a = uid then update trades set a_ok = true, updated_at = now() where id = t.id returning * into t;
  else update trades set b_ok = true, updated_at = now() where id = t.id returning * into t; end if;
  if not (t.a_ok and t.b_ok) then return trade_view(t); end if;
  if t.a_coins = 0 and t.b_coins = 0 and cardinality(t.a_items) = 0 and cardinality(t.b_items) = 0 then
    raise exception 'Üres cserét nem lehet elfogadni.';
  end if;

  -- végrehajtás: tárcák azonos sorrendben zárolva
  insert into casino_wallets (user_id) values (t.a), (t.b) on conflict (user_id) do nothing;
  perform 1 from casino_wallets where user_id in (t.a, t.b) order by user_id for update;
  select balance into ba from casino_wallets where user_id = t.a;
  select balance into bb from casino_wallets where user_id = t.b;
  if ba < t.a_coins then raise exception '% nem rendelkezik a felajánlott coinnal.', (select coalesce(display_name, username) from profiles where id = t.a); end if;
  if bb < t.b_coins then raise exception '% nem rendelkezik a felajánlott coinnal.', (select coalesce(display_name, username) from profiles where id = t.b); end if;
  select count(*) into n from inv where id = any(t.a_items) and user_id = t.a;
  if n <> cardinality(t.a_items) then raise exception 'Egy felajánlott tárgy már nincs meg — a csere megszakadt.'; end if;
  select count(*) into n from inv where id = any(t.b_items) and user_id = t.b;
  if n <> cardinality(t.b_items) then raise exception 'Egy felajánlott tárgy már nincs meg — a csere megszakadt.'; end if;

  update casino_wallets set balance = balance - t.a_coins + t.b_coins, updated_at = now() where user_id = t.a;
  update casino_wallets set balance = balance - t.b_coins + t.a_coins, updated_at = now() where user_id = t.b;
  update inv set user_id = t.b, origin = 'trade' where id = any(t.a_items) and user_id = t.a;
  update inv set user_id = t.a, origin = 'trade' where id = any(t.b_items) and user_id = t.b;
  update trades set status = 'done', updated_at = now() where id = t.id returning * into t;
  insert into casino_rounds (user_id, game, bet, payout, detail) values
    (t.a, 'trade', t.a_coins, t.b_coins, jsonb_build_object('trade', t.id, 'with', t.b)),
    (t.b, 'trade', t.b_coins, t.a_coins, jsonb_build_object('trade', t.id, 'with', t.a));
  perform av3d_fix_equipped(t.a);
  perform av3d_fix_equipped(t.b);
  return trade_view(t);
end $$;

-- ---------------------------------------------------------------- jogok
revoke all on function public.inv_view(bigint), public.av3d_fix_equipped(uuid), public.trade_view(public.trades) from public, anon, authenticated;
revoke all on function public.inv_list(), public.inv_sell(bigint[]), public.gift_open(), public.upg_roll(bigint, bigint[], text, numeric, uuid),
  public.upg_feed(), public.trade_open(uuid), public.trade_get(bigint), public.trade_incoming(), public.trade_offer(bigint, bigint, bigint[]),
  public.trade_cancel(bigint), public.trade_accept(bigint, int) from public, anon;
grant execute on function public.inv_list(), public.inv_sell(bigint[]), public.gift_open(), public.upg_roll(bigint, bigint[], text, numeric, uuid),
  public.upg_feed(), public.trade_open(uuid), public.trade_get(bigint), public.trade_incoming(), public.trade_offer(bigint, bigint, bigint[]),
  public.trade_cancel(bigint), public.trade_accept(bigint, int) to authenticated;

select 'ok' as eredmeny, (select count(*) from public.av3d_items) as targyak, (select count(*) from public.inv) as peldanyok;
