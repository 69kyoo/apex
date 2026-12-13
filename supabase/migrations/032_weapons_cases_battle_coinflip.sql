-- =====================================================================
--  032 — Fegyver-skinek (kés, pisztoly, AWP), ládák, Case Battle és
--  Coinflip (fej vagy írás, forint-érmével).
--
--  • Új tárgytípusok: knife / pistol / awp. Csak ládából, Upgraderből,
--    coinflipből és cserével szerezhetők (shop = false). A felszerelt skin
--    az avatarban (profiles.av3d) van: knife / pistol / awp kulcs.
--  • Ládák (cases + case_items): súlyozott sorsolás a szerveren; a várható
--    érték a láda árának kb. 88–92%-a.
--  • Case Battle: 2–4 játékos ugyanazokat a ládákat nyitja körönként.
--    Belépő = a kiválasztott ládák ára összesen (= átlagár × körök száma).
--    Aki összesen a legnagyobb értéket nyitja, MINDEN kinyitott tárgyat visz.
--    A szabad helyekre Mikulás-botok is beülhetnek.
--  • Coinflip: coin és/vagy tárgy a tét; az ellenfélnek 95–105%-os értékkel
--    kell beszállnia (vagy a ház beszáll coinnal). 50–50%, a győztes visz
--    mindent (a ház elleni nyereményből 5% a házé).
--
--  Előfeltétel: 005, 019, 030, 031 lefutott.
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

alter table public.av3d_items drop constraint if exists av3d_items_slot_check;
alter table public.av3d_items add constraint av3d_items_slot_check
  check (slot in ('hat','face','neck','back','hand','feet','aura','pet','look','emote','dance','knife','pistol','awp'));

create table if not exists public.cases (
  id    text primary key check (id ~ '^[a-z_]+$'),
  name  text not null,
  price bigint not null check (price > 0),
  color text not null default '#ffc93c',
  icon  text not null default '🎁',
  sort  int not null default 0,
  active boolean not null default true
);
create table if not exists public.case_items (
  case_id text not null references public.cases(id) on delete cascade,
  item_id text not null references public.av3d_items(id) on delete cascade,
  weight  int not null check (weight > 0),
  primary key (case_id, item_id)
);
alter table public.cases enable row level security;
alter table public.case_items enable row level security;
revoke all on public.cases, public.case_items from anon, authenticated;

-- ---------------------------------------------------------------- GENERÁLT (tools/gen032.mjs)
insert into public.av3d_items (id, slot, name, price, rarity, sort, owner_only, shop) values
  ('knife:huntsman_ginger', 'knife', 'Vadászkés | Mézeskalács', 300000, 'epic', 1, false, false),
  ('knife:flip_frost', 'knife', 'Flip-kés | Jégvirág', 420000, 'epic', 2, false, false),
  ('knife:karambit_candy', 'knife', 'Karambit | Cukorbot', 650000, 'legendary', 3, false, false),
  ('knife:bayonet_gold', 'knife', 'Bajonett | Színarany', 900000, 'legendary', 4, false, false),
  ('knife:butterfly_aurora', 'knife', 'Pillangókés | Északi fény', 1800000, 'mythic', 5, false, false),
  ('knife:karambit_ruby', 'knife', 'Karambit | Rubinszív', 2500000, 'mythic', 6, false, false),
  ('pistol:tinsel', 'pistol', 'Pisztoly | Girland', 8000, 'common', 7, false, false),
  ('pistol:snowcamo', 'pistol', 'Pisztoly | Hóterep', 15000, 'common', 8, false, false),
  ('pistol:redgold', 'pistol', 'Pisztoly | Bíbor-arany', 45000, 'rare', 9, false, false),
  ('pistol:neon', 'pistol', 'Pisztoly | Neon kaszinó', 90000, 'epic', 10, false, false),
  ('pistol:royal', 'pistol', 'Pisztoly | Royal Flush', 240000, 'legendary', 11, false, false),
  ('awp:gingerbread', 'awp', 'AWP | Mézeskalács', 20000, 'common', 12, false, false),
  ('awp:frost', 'awp', 'AWP | Fagy', 60000, 'rare', 13, false, false),
  ('awp:candy', 'awp', 'AWP | Cukorka', 110000, 'epic', 14, false, false),
  ('awp:jackpot', 'awp', 'AWP | Jackpot', 380000, 'legendary', 15, false, false),
  ('awp:aurora', 'awp', 'AWP | Sarki fény', 1500000, 'mythic', 16, false, false)
on conflict (id) do update set slot = excluded.slot, name = excluded.name, price = excluded.price, rarity = excluded.rarity, sort = excluded.sort, shop = excluded.shop;

insert into public.cases (id, name, price, color, icon, sort) values
  ('gingerbread', 'Mézeskalács láda', 12000, '#c77a3a', '🍪', 1),
  ('snowflake', 'Hópehely láda', 22500, '#5fb7ff', '❄️', 2),
  ('giftsack', 'Ajándékzsák', 85000, '#e8344e', '🎁', 3),
  ('jackpot', 'Arany jackpot láda', 250000, '#ffc93c', '👑', 4),
  ('aurora', 'Északi fény láda', 650000, '#3ef0c8', '🌌', 5)
on conflict (id) do update set name = excluded.name, price = excluded.price, color = excluded.color, icon = excluded.icon, sort = excluded.sort;

delete from public.case_items;
insert into public.case_items (case_id, item_id, weight) values
  ('gingerbread', 'emote:wave', 25559),
  ('gingerbread', 'emote:clap', 15673),
  ('gingerbread', 'pistol:tinsel', 15673),
  ('gingerbread', 'emote:salute', 10725),
  ('gingerbread', 'hat:elf', 7867),
  ('gingerbread', 'emote:bow', 6053),
  ('gingerbread', 'neck:scarf', 5383),
  ('gingerbread', 'pistol:snowcamo', 5383),
  ('gingerbread', 'awp:gingerbread', 3301),
  ('gingerbread', 'hat:santa', 1863),
  ('gingerbread', 'face:shades', 1657),
  ('gingerbread', 'pistol:redgold', 832),
  ('gingerbread', 'knife:huntsman_ginger', 33),
  ('snowflake', 'emote:salute', 26353),
  ('snowflake', 'hat:elf', 19685),
  ('snowflake', 'neck:scarf', 13775),
  ('snowflake', 'emote:cheer', 10289),
  ('snowflake', 'emote:heart', 6494),
  ('snowflake', 'hat:santa', 5074),
  ('snowflake', 'hand:candycane', 4098),
  ('snowflake', 'dance:bounce', 3551),
  ('snowflake', 'aura:sparkle', 2868),
  ('snowflake', 'pistol:redgold', 2375),
  ('snowflake', 'aura:snow', 2007),
  ('snowflake', 'awp:frost', 1499),
  ('snowflake', 'hat:antlers', 1049),
  ('snowflake', 'pistol:neon', 784),
  ('snowflake', 'knife:flip_frost', 67),
  ('snowflake', 'knife:karambit_candy', 33),
  ('giftsack', 'dance:bounce', 23219),
  ('giftsack', 'aura:snow', 13599),
  ('giftsack', 'awp:frost', 10345),
  ('giftsack', 'back:katana', 8209),
  ('giftsack', 'hat:antlers', 7402),
  ('giftsack', 'face:visor', 6719),
  ('giftsack', 'pistol:neon', 5631),
  ('giftsack', 'back:giftsack', 5192),
  ('giftsack', 'awp:candy', 4167),
  ('giftsack', 'neck:chain', 3657),
  ('giftsack', 'dance:floss', 3657),
  ('giftsack', 'pet:snowman', 2902),
  ('giftsack', 'aura:hearts', 2902),
  ('giftsack', 'pistol:royal', 1293),
  ('giftsack', 'knife:huntsman_ginger', 925),
  ('giftsack', 'knife:bayonet_gold', 178),
  ('jackpot', 'neck:chain', 14267),
  ('jackpot', 'pet:snowman', 11498),
  ('jackpot', 'back:cape', 10439),
  ('jackpot', 'pet:drone', 9537),
  ('jackpot', 'hat:horns', 8087),
  ('jackpot', 'face:mask', 6978),
  ('jackpot', 'pistol:royal', 5406),
  ('jackpot', 'hat:crown', 5106),
  ('jackpot', 'hand:saber', 5106),
  ('jackpot', 'feet:rocket', 3956),
  ('jackpot', 'dance:jingle', 3614),
  ('jackpot', 'aura:fire', 3188),
  ('jackpot', 'back:jetpack', 3188),
  ('jackpot', 'awp:jackpot', 2841),
  ('jackpot', 'knife:flip_frost', 2470),
  ('jackpot', 'aura:galaxy', 2242),
  ('jackpot', 'knife:karambit_candy', 1340),
  ('jackpot', 'aura:money', 416),
  ('jackpot', 'knife:butterfly_aurora', 322),
  ('aurora', 'dance:jingle', 13068),
  ('aurora', 'aura:fire', 11735),
  ('aurora', 'awp:jackpot', 10633),
  ('aurora', 'hat:halo', 9998),
  ('aurora', 'knife:flip_frost', 9429),
  ('aurora', 'aura:galaxy', 8680),
  ('aurora', 'aura:lightning', 7649),
  ('aurora', 'back:wings_angel', 6146),
  ('aurora', 'knife:karambit_candy', 5583),
  ('aurora', 'back:wings_dragon', 3778),
  ('aurora', 'knife:bayonet_gold', 3778),
  ('aurora', 'aura:aurora', 2675),
  ('aurora', 'awp:aurora', 2047),
  ('aurora', 'aura:money', 2047),
  ('aurora', 'knife:butterfly_aurora', 1645),
  ('aurora', 'knife:karambit_ruby', 1109);

-- ---------------------------------------------------------------- avatar: fegyver-skinek is felvehetők
create or replace function public.av3d_fix_equipped(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare av jsonb; s text; v text;
begin
  select av3d into av from profiles where id = p_user;
  if av is null then return; end if;
  foreach s in array array['hat','face','neck','back','hand','feet','aura','pet','knife','pistol','awp'] loop
    v := nullif(av->>s, '');
    if v is not null and exists (select 1 from av3d_items where id = s || ':' || v and price > 0 and not owner_only)
       and not exists (select 1 from inv where user_id = p_user and item_id = s || ':' || v) then
      av := av || jsonb_build_object(s, null);
    end if;
  end loop;
  update profiles set av3d = av where id = p_user;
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
  foreach s in array array['hat','face','neck','back','hand','feet','aura','pet','look','knife','pistol','awp'] loop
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

-- ---------------------------------------------------------------- segédek
create or replace function public.pname(p uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(display_name, ''), username, 'valaki') from profiles where id = p;
$$;

-- súlyozott sorsolás egy ládából (exponenciális kulcs: −ln(U)/súly → a legkisebb nyer)
create or replace function public.case_roll(p_case text)
returns text language sql volatile security definer set search_path = public as $$
  select item_id from case_items where case_id = p_case order by -ln(1.0 - random()) / weight limit 1;
$$;

create or replace function public.item_brief(p_item text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('item', id, 'name', name, 'slot', slot, 'rarity', rarity, 'value', price) from av3d_items where id = p_item;
$$;

-- tárgyak letétbe helyezése (coinflip): ellenőriz, töröl a leltárból, visszaadja a tárgy-azonosítókat
create or replace function public.inv_escrow(p_user uuid, p_ids bigint[], out item_ids text[], out total bigint)
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  item_ids := '{}'; total := 0;
  if p_ids is null or cardinality(p_ids) = 0 then return; end if;
  if cardinality(p_ids) > 10 then raise exception 'Legfeljebb 10 tárgyat tehetsz fel.'; end if;
  if cardinality(p_ids) <> cardinality(array(select distinct unnest(p_ids))) then raise exception 'Egy tárgyat csak egyszer tehetsz fel.'; end if;
  select count(*), coalesce(sum(t.price), 0), coalesce(array_agg(i.item_id), '{}') into n, total, item_ids
    from inv i join av3d_items t on t.id = i.item_id where i.id = any(p_ids) and i.user_id = p_user and t.tradable;
  if n <> cardinality(p_ids) then raise exception 'Valamelyik tárgy nincs meg neked (vagy nem tehető fel).'; end if;
  if exists (select 1 from trades where status = 'open' and ((a = p_user and a_items && p_ids) or (b = p_user and b_items && p_ids))) then
    raise exception 'Valamelyik tárgy épp egy cserében szerepel.';
  end if;
  delete from inv where id = any(p_ids) and user_id = p_user;
  perform av3d_fix_equipped(p_user);
end $$;

create or replace function public.inv_give(p_user uuid, p_items text[], p_origin text)
returns void language sql security definer set search_path = public as $$
  insert into inv (user_id, item_id, origin) select p_user, x, p_origin from unnest(coalesce(p_items, '{}')) x;
$$;

-- ---------------------------------------------------------------- ládanyitás (egyedül)
create table if not exists public.case_opens (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  case_id    text not null,
  item_id    text not null,
  value      bigint not null,
  idem       uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, idem)
);
create index if not exists case_opens_recent_idx on public.case_opens (created_at desc);
alter table public.case_opens enable row level security;
revoke all on public.case_opens from anon, authenticated;

create or replace function public.case_list()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'price', c.price, 'color', c.color, 'icon', c.icon,
           'items', (select jsonb_agg(jsonb_build_object('item', t.id, 'name', t.name, 'slot', t.slot, 'rarity', t.rarity, 'value', t.price,
                       'chance', round(ci.weight::numeric / (select sum(weight) from case_items where case_id = c.id), 6)) order by t.price desc)
                       from case_items ci join av3d_items t on t.id = ci.item_id where ci.case_id = c.id)) order by c.sort), '[]'::jsonb)
    from cases c where c.active;
$$;

create or replace function public.case_open(p_case text, p_idem uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; c public.cases; pick text; val bigint; nid bigint; bal bigint; rig text := casino_rig_mode();
begin
  if p_idem is null then raise exception 'Hiányzó azonosító.'; end if;
  w := casino_wallet_lock();
  if exists (select 1 from case_opens where user_id = w.user_id and idem = p_idem) then raise exception 'Ez a nyitás már lefutott.'; end if;
  select * into c from cases where id = p_case and active;
  if c.id is null then raise exception 'Nincs ilyen láda.'; end if;
  if w.balance < c.price then raise exception 'Nincs elég coinod. A láda % coin.', c.price; end if;
  if rig = 'win' then
    select ci.item_id into pick from case_items ci join av3d_items t on t.id = ci.item_id where ci.case_id = c.id and t.price > c.price order by random() limit 1;
  elsif rig = 'lose' then
    select ci.item_id into pick from case_items ci join av3d_items t on t.id = ci.item_id where ci.case_id = c.id and t.price < c.price order by random() limit 1;
  end if;
  if pick is null then pick := case_roll(c.id); end if;
  select price into val from av3d_items where id = pick;
  update casino_wallets set balance = balance - c.price, wagered = wagered + c.price,
         won_total = won_total + greatest(val - c.price, 0), updated_at = now()
   where user_id = w.user_id returning balance into bal;
  insert into inv (user_id, item_id, origin) values (w.user_id, pick, 'case') returning id into nid;
  insert into case_opens (user_id, case_id, item_id, value, idem) values (w.user_id, c.id, pick, val, p_idem);
  insert into casino_rounds (user_id, game, bet, payout, detail) values (w.user_id, 'case', c.price, val, jsonb_build_object('case', c.id, 'item', pick));
  return jsonb_build_object('balance', bal, 'case', c.id, 'price', c.price, 'item', inv_view(nid));
end $$;

-- ---------------------------------------------------------------- CASE BATTLE
create table if not exists public.battles (
  id         bigint generated always as identity primary key,
  creator    uuid not null references public.profiles(id) on delete cascade,
  cases      text[] not null,
  slots      int not null check (slots between 2 and 4),
  cost       bigint not null check (cost > 0),
  seats      jsonb not null default '[]'::jsonb,
  status     text not null default 'open' check (status in ('open','done','cancelled')),
  results    jsonb,
  totals     jsonb,
  winner     int,
  created_at timestamptz not null default now(),
  started_at timestamptz
);
create index if not exists battles_status_idx on public.battles (status, created_at desc);
alter table public.battles enable row level security;
revoke all on public.battles from anon, authenticated;

create or replace function public.battle_view(b public.battles)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', b.id, 'creator', b.creator, 'cases', to_jsonb(b.cases), 'slots', b.slots, 'cost', b.cost,
    'seats', b.seats, 'status', b.status, 'results', b.results, 'totals', b.totals, 'winner', b.winner,
    'created_at', b.created_at, 'started_at', b.started_at, 'now', now(),
    'value', (select coalesce(sum(t.price), 0) from unnest(b.cases) x join cases t on t.id = x));
$$;

create or replace function public.battle_run(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare b public.battles; r int; s int; pick text; res jsonb := '[]'::jsonb; rw jsonb; tot bigint[]; best bigint; win int; uid uuid; items text[] := '{}'; v bigint; total bigint := 0;
begin
  select * into b from battles where id = p_id for update;
  tot := array_fill(0::bigint, array[b.slots]);
  for r in 1 .. cardinality(b.cases) loop
    rw := '[]'::jsonb;
    for s in 1 .. b.slots loop
      pick := case_roll(b.cases[r]);
      select price into v from av3d_items where id = pick;
      tot[s] := tot[s] + v; total := total + v; items := items || pick;
      rw := rw || jsonb_build_array(item_brief(pick));
    end loop;
    res := res || jsonb_build_array(rw);
  end loop;
  select max(x) into best from unnest(tot) x;
  select i into win from generate_subscripts(tot, 1) i where tot[i] = best order by random() limit 1;
  uid := nullif(b.seats->(win - 1)->>'uid', '')::uuid;
  if uid is not null then
    perform inv_give(uid, items, 'battle');
    update casino_wallets set won_total = won_total + greatest(total - b.cost, 0), updated_at = now() where user_id = uid;
  end if;
  for s in 1 .. b.slots loop
    uid := nullif(b.seats->(s - 1)->>'uid', '')::uuid;
    if uid is not null then
      insert into casino_rounds (user_id, game, bet, payout, detail)
      values (uid, 'battle', b.cost, case when s = win then total else 0 end, jsonb_build_object('battle', b.id, 'seat', s));
    end if;
  end loop;
  update battles set status = 'done', results = res, totals = to_jsonb(tot), winner = win - 1, started_at = now() where id = p_id;
end $$;

create or replace function public.battle_create(p_cases text[], p_slots int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; cost bigint; n int; b public.battles;
begin
  w := casino_wallet_lock();
  if p_cases is null or cardinality(p_cases) < 1 then raise exception 'Válassz legalább egy ládát.'; end if;
  if cardinality(p_cases) > 12 then raise exception 'Legfeljebb 12 kör lehet.'; end if;
  if p_slots is null or p_slots not between 2 and 4 then raise exception '2–4 játékos lehet egy csatában.'; end if;
  select count(*), coalesce(sum(c.price), 0) into n, cost from unnest(p_cases) x join cases c on c.id = x and c.active;
  if n <> cardinality(p_cases) then raise exception 'Ismeretlen láda a listában.'; end if;
  if (select count(*) from battles where creator = w.user_id and status = 'open') >= 3 then raise exception 'Egyszerre legfeljebb 3 nyitott csatád lehet.'; end if;
  if w.balance < cost then raise exception 'Nincs elég coinod: a belépő % coin.', cost; end if;
  update casino_wallets set balance = balance - cost, wagered = wagered + cost, updated_at = now() where user_id = w.user_id;
  insert into battles (creator, cases, slots, cost, seats)
  values (w.user_id, p_cases, p_slots, cost, jsonb_build_array(jsonb_build_object('uid', w.user_id, 'name', pname(w.user_id), 'bot', false)))
  returning * into b;
  return battle_view(b) || jsonb_build_object('balance', w.balance - cost);
end $$;

create or replace function public.battle_join(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; b public.battles;
begin
  w := casino_wallet_lock();
  select * into b from battles where id = p_id for update;
  if b.id is null then raise exception 'Nincs ilyen csata.'; end if;
  if b.status <> 'open' then raise exception 'Ez a csata már elindult vagy lezárult.'; end if;
  if b.seats @> jsonb_build_array(jsonb_build_object('uid', w.user_id)) then raise exception 'Már bent vagy ebben a csatában.'; end if;
  if jsonb_array_length(b.seats) >= b.slots then raise exception 'Ez a csata már megtelt.'; end if;
  if w.balance < b.cost then raise exception 'Nincs elég coinod: a belépő % coin.', b.cost; end if;
  update casino_wallets set balance = balance - b.cost, wagered = wagered + b.cost, updated_at = now() where user_id = w.user_id;
  update battles set seats = seats || jsonb_build_array(jsonb_build_object('uid', w.user_id, 'name', pname(w.user_id), 'bot', false))
   where id = p_id returning * into b;
  if jsonb_array_length(b.seats) >= b.slots then perform battle_run(p_id); end if;
  select * into b from battles where id = p_id;
  return battle_view(b) || jsonb_build_object('balance', w.balance - b.cost);
end $$;

create or replace function public.battle_bots(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); b public.battles; names text[] := array['🎅 Mikulás-bot', '🦌 Rudolf-bot', '🧝 Manó-bot']; k int := 1;
begin
  if uid is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  select * into b from battles where id = p_id for update;
  if b.id is null then raise exception 'Nincs ilyen csata.'; end if;
  if b.creator <> uid then raise exception 'Csak a csata létrehozója hívhat botokat.'; end if;
  if b.status <> 'open' then raise exception 'Ez a csata már elindult vagy lezárult.'; end if;
  while jsonb_array_length(b.seats) < b.slots loop
    b.seats := b.seats || jsonb_build_array(jsonb_build_object('uid', null, 'name', names[k], 'bot', true)); k := k + 1;
  end loop;
  update battles set seats = b.seats where id = p_id;
  perform battle_run(p_id);
  select * into b from battles where id = p_id;
  return battle_view(b);
end $$;

create or replace function public.battle_cancel(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; b public.battles;
begin
  w := casino_wallet_lock();
  select * into b from battles where id = p_id for update;
  if b.id is null then raise exception 'Nincs ilyen csata.'; end if;
  if b.creator <> w.user_id then raise exception 'Csak a létrehozó törölheti.'; end if;
  if b.status <> 'open' then raise exception 'Ez a csata már elindult vagy lezárult.'; end if;
  if jsonb_array_length(b.seats) > 1 then raise exception 'Már beszállt valaki — a csatát nem lehet visszavonni.'; end if;
  update casino_wallets set balance = balance + b.cost, wagered = greatest(wagered - b.cost, 0), updated_at = now() where user_id = w.user_id;
  update battles set status = 'cancelled' where id = p_id returning * into b;
  return battle_view(b) || jsonb_build_object('balance', w.balance + b.cost);
end $$;

create or replace function public.battle_list()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'open', (select coalesce(jsonb_agg(battle_view(b) order by b.created_at desc), '[]'::jsonb) from (select * from battles where status = 'open' order by created_at desc limit 40) b),
    'done', (select coalesce(jsonb_agg(battle_view(b) order by b.started_at desc), '[]'::jsonb) from (select * from battles where status = 'done' order by started_at desc limit 12) b),
    'now', now());
$$;

create or replace function public.battle_get(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare b public.battles;
begin
  if auth.uid() is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  select * into b from battles where id = p_id;
  if b.id is null then raise exception 'Nincs ilyen csata.'; end if;
  return battle_view(b);
end $$;

-- ---------------------------------------------------------------- COINFLIP
create table if not exists public.flips (
  id         bigint generated always as identity primary key,
  a          uuid not null references public.profiles(id) on delete cascade,
  a_side     text not null check (a_side in ('fej','iras')),
  a_coins    bigint not null default 0 check (a_coins >= 0),
  a_items    text[] not null default '{}',
  a_value    bigint not null check (a_value >= 100),
  b          uuid references public.profiles(id) on delete set null,
  b_bot      boolean not null default false,
  b_coins    bigint not null default 0,
  b_items    text[] not null default '{}',
  b_value    bigint not null default 0,
  status     text not null default 'open' check (status in ('open','done','cancelled')),
  result     text check (result in ('fej','iras')),
  winner     uuid,
  created_at timestamptz not null default now(),
  done_at    timestamptz
);
create index if not exists flips_status_idx on public.flips (status, created_at desc);
alter table public.flips enable row level security;
revoke all on public.flips from anon, authenticated;

create or replace function public.cf_view(f public.flips)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', f.id, 'a', f.a, 'a_name', pname(f.a), 'a_side', f.a_side, 'a_coins', f.a_coins, 'a_value', f.a_value,
    'a_items', (select coalesce(jsonb_agg(item_brief(x)), '[]'::jsonb) from unnest(f.a_items) x),
    'b', f.b, 'b_name', case when f.b_bot then '🎅 A ház' else pname(f.b) end, 'b_bot', f.b_bot, 'b_coins', f.b_coins, 'b_value', f.b_value,
    'b_items', (select coalesce(jsonb_agg(item_brief(x)), '[]'::jsonb) from unnest(f.b_items) x),
    'status', f.status, 'result', f.result, 'winner', f.winner, 'win_side', case when f.winner is null and f.status = 'done' then 'b' when f.winner = f.a then 'a' when f.status = 'done' then 'b' end,
    'created_at', f.created_at, 'done_at', f.done_at, 'now', now());
$$;

create or replace function public.cf_create(p_side text, p_coins bigint, p_items bigint[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; coins bigint := coalesce(p_coins, 0); e record; f public.flips;
begin
  w := casino_wallet_lock();
  if p_side not in ('fej', 'iras') then raise exception 'Válassz: fej vagy írás.'; end if;
  if coins < 0 then raise exception 'Érvénytelen összeg.'; end if;
  if coins > w.balance then raise exception 'Nincs elég coinod.'; end if;
  if (select count(*) from flips where a = w.user_id and status = 'open') >= 3 then raise exception 'Egyszerre legfeljebb 3 nyitott pénzfeldobásod lehet.'; end if;
  select * into e from inv_escrow(w.user_id, p_items);
  if coins + e.total < 100 then raise exception 'Legalább 100 coin értéket tegyél fel.'; end if;
  update casino_wallets set balance = balance - coins, wagered = wagered + coins + e.total, updated_at = now() where user_id = w.user_id;
  insert into flips (a, a_side, a_coins, a_items, a_value) values (w.user_id, p_side, coins, e.item_ids, coins + e.total) returning * into f;
  return cf_view(f) || jsonb_build_object('balance', w.balance - coins);
end $$;

-- a feldobás eredménye; p_for: kinek a rig-beállítása számít (tesztelési mód)
create or replace function public.cf_settle(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare f public.flips; res text; rig text := casino_rig_mode(); me uuid := auth.uid(); my_side text; win uuid; pot bigint; items text[];
begin
  select * into f from flips where id = p_id for update;
  res := case when random() < .5 then 'fej' else 'iras' end;
  my_side := case when me = f.a then f.a_side else (case when f.a_side = 'fej' then 'iras' else 'fej' end) end;
  if rig = 'win' then res := my_side; elsif rig = 'lose' then res := case when my_side = 'fej' then 'iras' else 'fej' end; end if;
  if res = f.a_side then win := f.a; else win := f.b; end if;     -- ház ellen: f.b = null
  items := f.a_items || f.b_items;
  if win is not null then
    if f.b_bot then pot := f.a_coins + floor(f.b_value * .95); else pot := f.a_coins + f.b_coins; end if;
    update casino_wallets set balance = balance + pot, won_total = won_total + greatest(pot + 0 - (case when win = f.a then f.a_coins else f.b_coins end), 0), updated_at = now() where user_id = win;
    perform inv_give(win, items, 'coinflip');
  end if;
  insert into casino_rounds (user_id, game, bet, payout, detail)
  values (f.a, 'coinflip', f.a_value, case when win = f.a then f.a_value + (case when f.b_bot then floor(f.b_value * .95) else f.b_value end) else 0 end, jsonb_build_object('flip', f.id, 'result', res));
  if f.b is not null then
    insert into casino_rounds (user_id, game, bet, payout, detail)
    values (f.b, 'coinflip', f.b_value, case when win = f.b then f.a_value + f.b_value else 0 end, jsonb_build_object('flip', f.id, 'result', res));
  end if;
  update flips set status = 'done', result = res, winner = win, done_at = now() where id = p_id;
end $$;

create or replace function public.cf_join(p_id bigint, p_coins bigint, p_items bigint[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; coins bigint := coalesce(p_coins, 0); e record; f public.flips; v bigint; bal bigint;
begin
  w := casino_wallet_lock();
  select * into f from flips where id = p_id for update;
  if f.id is null then raise exception 'Nincs ilyen pénzfeldobás.'; end if;
  if f.status <> 'open' then raise exception 'Ezt már valaki elvitte.'; end if;
  if f.a = w.user_id then raise exception 'A saját feldobásodba nem szállhatsz be.'; end if;
  if coins < 0 or coins > w.balance then raise exception 'Nincs elég coinod.'; end if;
  select * into e from inv_escrow(w.user_id, p_items);
  v := coins + e.total;
  if v < ceil(f.a_value * .95) or v > floor(f.a_value * 1.05) then
    raise exception 'A tétednek % és % coin között kell lennie (most: %).', ceil(f.a_value * .95), floor(f.a_value * 1.05), v;
  end if;
  update casino_wallets set balance = balance - coins, wagered = wagered + v, updated_at = now() where user_id = w.user_id;
  update flips set b = w.user_id, b_coins = coins, b_items = e.item_ids, b_value = v where id = p_id;
  perform cf_settle(p_id);
  select * into f from flips where id = p_id;
  select balance into bal from casino_wallets where user_id = w.user_id;
  return cf_view(f) || jsonb_build_object('balance', bal);
end $$;

create or replace function public.cf_bot(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; f public.flips; bal bigint;
begin
  w := casino_wallet_lock();
  select * into f from flips where id = p_id for update;
  if f.id is null then raise exception 'Nincs ilyen pénzfeldobás.'; end if;
  if f.a <> w.user_id then raise exception 'Csak a saját feldobásodhoz hívhatod a házat.'; end if;
  if f.status <> 'open' then raise exception 'Ez a feldobás már lezárult.'; end if;
  update flips set b_bot = true, b_value = f.a_value, b_coins = f.a_value where id = p_id;
  perform cf_settle(p_id);
  select * into f from flips where id = p_id;
  select balance into bal from casino_wallets where user_id = w.user_id;
  return cf_view(f) || jsonb_build_object('balance', bal);
end $$;

create or replace function public.cf_cancel(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; f public.flips; bal bigint;
begin
  w := casino_wallet_lock();
  select * into f from flips where id = p_id for update;
  if f.id is null then raise exception 'Nincs ilyen pénzfeldobás.'; end if;
  if f.a <> w.user_id then raise exception 'Csak a sajátodat vonhatod vissza.'; end if;
  if f.status <> 'open' then raise exception 'Ez a feldobás már lezárult.'; end if;
  update casino_wallets set balance = balance + f.a_coins, wagered = greatest(wagered - f.a_value, 0), updated_at = now() where user_id = w.user_id returning balance into bal;
  perform inv_give(w.user_id, f.a_items, 'refund');
  update flips set status = 'cancelled', done_at = now() where id = p_id returning * into f;
  return cf_view(f) || jsonb_build_object('balance', bal);
end $$;

create or replace function public.cf_list()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'open', (select coalesce(jsonb_agg(cf_view(f) order by f.a_value desc, f.created_at desc), '[]'::jsonb) from (select * from flips where status = 'open' order by created_at desc limit 40) f),
    'done', (select coalesce(jsonb_agg(cf_view(f) order by f.done_at desc), '[]'::jsonb) from (select * from flips where status = 'done' order by done_at desc limit 15) f),
    'now', now());
$$;

create or replace function public.cf_get(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare f public.flips;
begin
  if auth.uid() is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  select * into f from flips where id = p_id;
  if f.id is null then raise exception 'Nincs ilyen pénzfeldobás.'; end if;
  return cf_view(f);
end $$;

-- ---------------------------------------------------------------- jogok
revoke all on function public.pname(uuid), public.case_roll(text), public.item_brief(text), public.inv_escrow(uuid, bigint[]),
  public.inv_give(uuid, text[], text), public.battle_view(public.battles), public.battle_run(bigint), public.cf_view(public.flips), public.cf_settle(bigint)
  from public, anon, authenticated;
revoke all on function public.case_list(), public.case_open(text, uuid), public.battle_create(text[], int), public.battle_join(bigint),
  public.battle_bots(bigint), public.battle_cancel(bigint), public.battle_list(), public.battle_get(bigint),
  public.cf_create(text, bigint, bigint[]), public.cf_join(bigint, bigint, bigint[]), public.cf_bot(bigint), public.cf_cancel(bigint),
  public.cf_list(), public.cf_get(bigint) from public, anon;
grant execute on function public.case_list(), public.case_open(text, uuid), public.battle_create(text[], int), public.battle_join(bigint),
  public.battle_bots(bigint), public.battle_cancel(bigint), public.battle_list(), public.battle_get(bigint),
  public.cf_create(text, bigint, bigint[]), public.cf_join(bigint, bigint, bigint[]), public.cf_bot(bigint), public.cf_cancel(bigint),
  public.cf_list(), public.cf_get(bigint) to authenticated;

select 'ok' as eredmeny, (select count(*) from public.av3d_items) as targyak, (select count(*) from public.cases) as ladak,
       (select count(*) from public.case_items) as lada_tartalom;
