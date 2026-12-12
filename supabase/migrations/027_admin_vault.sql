-- =====================================================================
--  027 — Admin Vault: a kaszinó adminisztrátori vezérlőközpontja
--
--  • Játék-beállítások (casino_game_config): játék ki-/bekapcsolása,
--    minimum és maximum tét. A tiltást és a téthatárt az ADATBÁZIS
--    kényszeríti ki (trigger), nem a böngésző.
--  • Kaszinó-kitiltás játékosonként (profiles.casino_banned_until).
--  • Kliens hibanapló (client_errors), korlátozott gyakorisággal.
--  • Vault lekérdezések: áttekintés, felhasználók, felhasználó részletei
--    (tárca-előzmények), gazdaság (pénzforgalom, gyanús duplikált
--    tranzakciók), monitorozás (élő körök, események, hibák, értesítések).
--  • Minden vault_* függvény ellenőrzi az admin jogot (require_admin), és
--    minden módosítás bekerül az admin naplóba (célponttal, adatokkal).
--
--  A „szerencse” (019) csak virtuális, valódi értékre nem váltható coinokra
--  vonatkozik, tesztelési / kiegyensúlyozási célra; minden beállítása naplózott.
--
--  Előfeltétel: 003, 005, 007, 010, 018, 019, 025, 026 már lefutott.
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

-- ---------- napló bővítése ----------
alter table public.admin_log add column if not exists target uuid references public.profiles(id) on delete set null;
alter table public.admin_log add column if not exists meta jsonb;
create index if not exists admin_log_created_idx on public.admin_log (created_at desc);
create index if not exists admin_log_target_idx on public.admin_log (target, created_at desc);

create or replace function public.vault_note(p_action text, p_detail text, p_target uuid default null, p_meta jsonb default null)
returns void language sql security definer set search_path = public as $$
  insert into public.admin_log (actor, action, detail, target, meta) values (auth.uid(), p_action, left(p_detail, 300), p_target, p_meta);
$$;
revoke all on function public.vault_note(text, text, uuid, jsonb) from public, anon, authenticated;

-- ---------- játék-beállítások ----------
create table if not exists public.casino_game_config (
  game       text primary key,
  enabled    boolean not null default true,
  min_bet    bigint not null default 1 check (min_bet >= 1),
  max_bet    bigint check (max_bet is null or max_bet >= 1),
  note       text,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  check (max_bet is null or max_bet >= min_bet)
);
insert into public.casino_game_config (game) select g from unnest(array['plinko','roulette','wheel','crash','avia','blackjack','mines','stocks','chicken','slot','heist']) g
on conflict (game) do nothing;
alter table public.casino_game_config enable row level security;
drop policy if exists "game config readable" on public.casino_game_config;
create policy "game config readable" on public.casino_game_config for select to authenticated using (true);
revoke all on public.casino_game_config from anon, authenticated;
grant select on public.casino_game_config to authenticated;

-- ---------- kitiltás ----------
alter table public.profiles add column if not exists casino_banned_until timestamptz;
alter table public.profiles add column if not exists casino_ban_reason text;

-- ---------- kikényszerítés: új kör indításakor ----------
-- egylépéses játékok: a casino_rounds beszúrásakor (a tét levonása ugyanabban a tranzakcióban visszagörgetődik)
-- többlépéses játékok: a casino_live beszúrásakor (a már futó kör befejezhető)
create or replace function public.casino_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare cfg public.casino_game_config; ban timestamptz; reason text;
begin
  if TG_TABLE_NAME = 'casino_rounds' and new.game not in ('plinko','roulette','wheel','avia','slot','heist') then return new; end if;
  if TG_TABLE_NAME = 'casino_live' and new.game not in ('blackjack','mines','chicken','crash','stocks') then return new; end if;
  select casino_banned_until, casino_ban_reason into ban, reason from profiles where id = new.user_id;
  if ban is not null and ban > now() then
    raise exception 'Ki vagy tiltva a kaszinóból eddig: %.%', to_char(ban at time zone 'Europe/Budapest', 'YYYY.MM.DD HH24:MI'),
      coalesce(' Indok: ' || reason, '') using errcode = 'P0001';
  end if;
  select * into cfg from casino_game_config where game = new.game;
  if cfg.game is not null then
    if not cfg.enabled then raise exception 'Ez a játék most karbantartás miatt szünetel.' using errcode = 'P0001'; end if;
    if new.bet < cfg.min_bet then raise exception 'Ennél a játéknál a minimális tét % coin.', cfg.min_bet using errcode = 'P0001'; end if;
    if cfg.max_bet is not null and new.bet > cfg.max_bet then raise exception 'Ennél a játéknál a maximális tét % coin.', cfg.max_bet using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
drop trigger if exists casino_rounds_guard on public.casino_rounds;
create trigger casino_rounds_guard before insert on public.casino_rounds for each row execute function public.casino_guard();
drop trigger if exists casino_live_guard on public.casino_live;
create trigger casino_live_guard before insert on public.casino_live for each row execute function public.casino_guard();
revoke all on function public.casino_guard() from public, anon, authenticated;

-- ---------- kliens hibanapló ----------
create table if not exists public.client_errors (
  id         bigint generated always as identity primary key,
  user_id    uuid references public.profiles(id) on delete set null,
  page       text,
  message    text not null,
  stack      text,
  ua         text,
  created_at timestamptz not null default now()
);
create index if not exists client_errors_created_idx on public.client_errors (created_at desc);
alter table public.client_errors enable row level security;
revoke all on public.client_errors from anon, authenticated;

create or replace function public.log_client_error(p_page text, p_message text, p_stack text default null, p_ua text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  -- legfeljebb 20 hiba / óra / felhasználó
  if (select count(*) from client_errors where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 20 then return; end if;
  insert into client_errors (user_id, page, message, stack, ua)
  values (auth.uid(), left(p_page, 80), left(coalesce(p_message, '?'), 500), left(p_stack, 2000), left(p_ua, 200));
  delete from client_errors where created_at < now() - interval '30 days';
end $$;
revoke all on function public.log_client_error(text, text, text, text) from public, anon;
grant execute on function public.log_client_error(text, text, text, text) to authenticated;

-- ---------- ranglista: azonosító + figura is (a ranglistán is látszik a Mini-én) ----------
create or replace function public.casino_top()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(t), '[]'::jsonb) from (
    select p.id, p.username, p.display_name, p.color, p.avatar_url, p.mii, w.balance, w.won_total
      from casino_wallets w join profiles p on p.id = w.user_id
     where not casino_hidden(p.id)
     order by w.balance desc limit 10) t;
$$;

-- =====================================================================
--  VAULT LEKÉRDEZÉSEK (csak admin)
-- =====================================================================
create or replace function public.vault_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d timestamptz := now() - interval '24 hours';
begin
  perform require_admin();
  return jsonb_build_object(
    'users',        (select count(*) from profiles),
    'active_15m',   (select count(*) from user_activity where last_seen_at > now() - interval '15 minutes'),
    'active_24h',   (select count(*) from user_activity where last_seen_at > d),
    'supply',       (select coalesce(sum(balance), 0) from casino_wallets),
    'wallets',      (select count(*) from casino_wallets),
    'rounds_24h',   (select count(*) from casino_rounds where created_at > d and casino_is_game(game) and bet > 0),
    'wagered_24h',  (select coalesce(sum(bet), 0) from casino_rounds where created_at > d and casino_is_game(game)),
    'paid_24h',     (select coalesce(sum(payout), 0) from casino_rounds where created_at > d and casino_is_game(game)),
    'players_24h',  (select count(distinct user_id) from casino_rounds where created_at > d and casino_is_game(game)),
    'messages_24h', (select count(*) from messages where created_at > d) + (select count(*) from direct_messages where created_at > d),
    'errors_24h',   (select count(*) from client_errors where created_at > d),
    'notifs_24h',   (select count(*) from notifications where created_at > d),
    'banned',       (select count(*) from profiles where casino_banned_until > now()),
    'rigged',       (select count(*) from casino_rig),
    'biggest_24h',  (select to_jsonb(b) from (select p.username, p.display_name, r.game, r.bet, r.payout, r.payout - r.bet as profit, r.created_at
                       from casino_rounds r join profiles p on p.id = r.user_id
                      where r.created_at > d and casino_is_game(r.game) and r.payout > r.bet order by r.payout - r.bet desc limit 1) b),
    'games',        (select coalesce(jsonb_agg(g order by g.rounds desc), '[]'::jsonb) from (
                       select c.game, c.enabled, c.min_bet, c.max_bet,
                              count(r.id) as rounds, coalesce(sum(r.bet), 0) as wagered, coalesce(sum(r.payout), 0) as paid,
                              count(distinct r.user_id) as players,
                              case when sum(r.bet) > 0 then round(sum(r.payout)::numeric * 100 / sum(r.bet), 1) end as rtp
                         from casino_game_config c left join casino_rounds r on r.game = c.game and r.created_at > d and r.bet > 0
                        group by c.game, c.enabled, c.min_bet, c.max_bet) g),
    'rtp_all',      (select coalesce(jsonb_object_agg(game, rtp), '{}'::jsonb) from (
                       select game, round(sum(payout)::numeric * 100 / nullif(sum(bet), 0), 1) as rtp
                         from casino_rounds where casino_is_game(game) and bet > 0 group by game) a),
    'hours',        (select jsonb_agg(jsonb_build_object('h', g, 'rounds', coalesce(x.n, 0), 'wagered', coalesce(x.w, 0)) order by g) from generate_series(0, 23) g
                       left join (select floor(extract(epoch from (now() - created_at)) / 3600)::int as ago, count(*) n, sum(bet) w
                                    from casino_rounds where created_at > d and casino_is_game(game) group by 1) x on x.ago = 23 - g),
    'log',          (select coalesce(jsonb_agg(l), '[]'::jsonb) from (
                       select a.action, a.detail, a.created_at, p.username as actor from admin_log a left join profiles p on p.id = a.actor
                        order by a.created_at desc limit 8) l)
  );
end $$;

create or replace function public.vault_users(p_query text default null, p_limit int default 100)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return coalesce((select jsonb_agg(u order by u.balance desc nulls last) from (
    select p.id, p.username, p.display_name, p.color, p.avatar_url, p.mii, p.role, p.level, p.title,
           p.muted_until, p.casino_banned_until, p.casino_ban_reason, p.created_at,
           coalesce(w.balance, 1000) as balance, w.wagered, w.won_total,
           a.last_seen_at, a.last_where, rg.mode as rig,
           (select count(*) from casino_rounds r where r.user_id = p.id and casino_is_game(r.game)) as rounds
      from profiles p
      left join casino_wallets w on w.user_id = p.id
      left join user_activity a on a.user_id = p.id
      left join casino_rig rg on rg.user_id = p.id
     where coalesce(btrim(p_query), '') = '' or p.username ilike '%' || btrim(p_query) || '%' or coalesce(p.display_name, '') ilike '%' || btrim(p_query) || '%'
     limit least(greatest(coalesce(p_limit, 100), 1), 500)) u), '[]'::jsonb);
end $$;

create or replace function public.vault_user(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.profiles;
begin
  perform require_admin();
  select * into p from profiles where id = p_user;
  if p.id is null then raise exception 'Nincs ilyen felhasználó.'; end if;
  return jsonb_build_object(
    'profile', to_jsonb(p) - 'mii' || jsonb_build_object('mii', p.mii),
    'stats', player_stats(p_user),
    'wallet', (select to_jsonb(w) from casino_wallets w where w.user_id = p_user),
    'activity', (select to_jsonb(a) from user_activity a where a.user_id = p_user),
    'rig', (select mode from casino_rig where user_id = p_user),
    'history', (select coalesce(jsonb_agg(h order by h.created_at desc), '[]'::jsonb) from (
        select id, game, bet, payout, payout - bet as delta, detail, created_at from casino_rounds
         where user_id = p_user order by created_at desc limit 120) h),
    'transfers', (select coalesce(jsonb_agg(t order by t.created_at desc), '[]'::jsonb) from (
        select t.id, t.amount, t.note, t.created_at, t.from_user = p_user as outgoing,
               coalesce(pp.display_name, pp.username) as peer
          from casino_transfers t left join profiles pp on pp.id = case when t.from_user = p_user then t.to_user else t.from_user end
         where t.from_user = p_user or t.to_user = p_user order by t.created_at desc limit 50) t),
    'purchases', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
        select item_id, price, created_at from mii_purchases where user_id = p_user order by created_at desc limit 50) x),
    'messages', jsonb_build_object(
        'channel', (select count(*) from messages where user_id = p_user),
        'dm', (select count(*) from direct_messages where sender = p_user),
        'last', (select max(created_at) from messages where user_id = p_user)),
    'log', (select coalesce(jsonb_agg(l order by l.created_at desc), '[]'::jsonb) from (
        select a.action, a.detail, a.created_at, pa.username as actor from admin_log a left join profiles pa on pa.id = a.actor
         where a.target = p_user or a.detail ilike '%' || p.username || '%' order by a.created_at desc limit 40) l)
  );
end $$;

create or replace function public.vault_economy()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d7 timestamptz := now() - interval '7 days';
begin
  perform require_admin();
  return jsonb_build_object(
    'supply', (select coalesce(sum(balance), 0) from casino_wallets),
    'median', (select percentile_cont(0.5) within group (order by balance) from casino_wallets),
    'distribution', (select coalesce(jsonb_agg(jsonb_build_object('bucket', b, 'n', n) order by b), '[]'::jsonb) from (
        select case when balance < 1000 then 0 when balance < 10000 then 1 when balance < 100000 then 2
                    when balance < 1000000 then 3 when balance < 10000000 then 4 else 5 end as b, count(*) n
          from casino_wallets group by 1) x),
    -- pénzforrások és -nyelők (7 nap): a nem-játék körök típusonként
    'flows', (select coalesce(jsonb_agg(f order by abs(f.net) desc), '[]'::jsonb) from (
        select game as kind, count(*) as n, sum(payout) as inflow, sum(bet) as outflow, sum(payout - bet) as net
          from casino_rounds where created_at > d7 and not casino_is_game(game) group by game) f),
    'games_net_7d', (select coalesce(sum(bet - payout), 0) from casino_rounds where created_at > d7 and casino_is_game(game)),
    'transfers_7d', (select jsonb_build_object('n', count(*), 'sum', coalesce(sum(amount), 0)) from casino_transfers where created_at > d7),
    'feed', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
        select 'round' as type, r.id, p.username, r.game as kind, r.payout - r.bet as delta, r.created_at
          from casino_rounds r join profiles p on p.id = r.user_id where not casino_is_game(r.game)
        union all
        select 'transfer', t.id, coalesce(pf.username, '?') || ' → ' || coalesce(pt.username, '?'), 'pay', t.amount, t.created_at
          from casino_transfers t left join profiles pf on pf.id = t.from_user left join profiles pt on pt.id = t.to_user
        order by created_at desc limit 80) x),
    'cosmetics', jsonb_build_object(
        'mii_sold', (select count(*) from mii_purchases), 'mii_revenue', (select coalesce(sum(price), 0) from mii_purchases),
        'mii_top', (select coalesce(jsonb_agg(t), '[]'::jsonb) from (
            select i.id, i.name, i.rarity, count(*) n, sum(m.price) revenue from mii_purchases m join mii_items i on i.id = m.item_id
             group by i.id, i.name, i.rarity order by count(*) desc limit 8) t),
        'cosm_sold', (select count(*) from cosm_owned),
        'cosm_revenue', (select coalesce(sum(bet), 0) from casino_rounds where game = 'cosm'),
        'mii_users', (select count(*) from profiles where (mii->>'use')::boolean)),
    -- gyanús duplikált tranzakciók
    'duplicates', jsonb_build_object(
        'transfers', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
            select pf.username as from_user, pt.username as to_user, a.amount, count(*) as n, min(a.created_at) as first_at, max(b.created_at) as last_at
              from casino_transfers a join casino_transfers b
                on b.from_user = a.from_user and b.to_user = a.to_user and b.amount = a.amount and b.id > a.id
               and b.created_at - a.created_at < interval '10 seconds'
              left join profiles pf on pf.id = a.from_user left join profiles pt on pt.id = a.to_user
             group by pf.username, pt.username, a.amount order by max(b.created_at) desc limit 30) x),
        'rounds', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
            select p.username, a.game, a.bet, a.payout, count(*) as n, max(b.created_at) as last_at
              from casino_rounds a join casino_rounds b
                on b.user_id = a.user_id and b.game = a.game and b.bet = a.bet and b.payout = a.payout and b.id > a.id
               and b.created_at - a.created_at < interval '1 second'
              join profiles p on p.id = a.user_id
             where not casino_is_game(a.game) and a.game not in ('freespin')
             group by p.username, a.game, a.bet, a.payout order by max(b.created_at) desc limit 30) x))
  );
end $$;

create or replace function public.vault_monitor()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d timestamptz := now() - interval '24 hours';
begin
  perform require_admin();
  return jsonb_build_object(
    'rounds', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
        select r.id, p.username, p.display_name, p.color, r.game, r.bet, r.payout, r.created_at
          from casino_rounds r join profiles p on p.id = r.user_id order by r.created_at desc limit 60) x),
    'events', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
        select e.kind, e.created_at, pt.username as target, pc.username as by from admin_events e
          left join profiles pt on pt.id = e.target left join profiles pc on pc.id = e.created_by
         order by e.created_at desc limit 40) x),
    'errors', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
        select c.id, p.username, c.page, c.message, c.created_at from client_errors c left join profiles p on p.id = c.user_id
         order by c.created_at desc limit 50) x),
    'notifications', jsonb_build_object(
        'by_kind', (select coalesce(jsonb_object_agg(kind, n), '{}'::jsonb) from (select kind, count(*) n from notifications where created_at > d group by kind) k),
        'unread', (select count(*) from notifications where read_at is null),
        'read_rate', (select round(count(*) filter (where read_at is not null)::numeric * 100 / nullif(count(*), 0), 1) from notifications where created_at > d)),
    'active', (select coalesce(jsonb_agg(x order by x.last_seen_at desc), '[]'::jsonb) from (
        select p.id, p.username, p.display_name, p.color, a.last_seen_at, a.last_where from user_activity a join profiles p on p.id = a.user_id
         where a.last_seen_at > now() - interval '30 minutes' order by a.last_seen_at desc limit 50) x),
    'log', (select coalesce(jsonb_agg(l order by l.created_at desc), '[]'::jsonb) from (
        select a.id, a.action, a.detail, a.created_at, a.meta, pa.username as actor, pt.username as target
          from admin_log a left join profiles pa on pa.id = a.actor left join profiles pt on pt.id = a.target
         order by a.created_at desc limit 120) l)
  );
end $$;

-- =====================================================================
--  VAULT MŰVELETEK (csak admin, mind naplózva)
-- =====================================================================
create or replace function public.vault_game_set(p_game text, p_enabled boolean, p_min bigint, p_max bigint, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare old public.casino_game_config; nw public.casino_game_config;
begin
  perform require_admin();
  select * into old from casino_game_config where game = p_game;
  if old.game is null then raise exception 'Ismeretlen játék.'; end if;
  if coalesce(p_min, 1) < 1 then raise exception 'A minimális tét legalább 1.'; end if;
  if p_max is not null and p_max < coalesce(p_min, 1) then raise exception 'A maximális tét nem lehet kisebb a minimálisnál.'; end if;
  update casino_game_config set enabled = coalesce(p_enabled, enabled), min_bet = coalesce(p_min, 1), max_bet = p_max,
         note = nullif(left(btrim(coalesce(p_note, '')), 200), ''), updated_by = auth.uid(), updated_at = now()
   where game = p_game returning * into nw;
  perform vault_note('játék beállítás', p_game || ': ' || case when nw.enabled then 'be' else 'KI' end
                     || ', tét ' || nw.min_bet || '–' || coalesce(nw.max_bet::text, '∞'), null,
                     jsonb_build_object('game', p_game, 'old', to_jsonb(old), 'new', to_jsonb(nw)));
  return to_jsonb(nw);
end $$;

create or replace function public.vault_ban(p_user uuid, p_minutes int, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uname text; until timestamptz;
begin
  perform require_admin();
  if p_user = auth.uid() and coalesce(p_minutes, 0) > 0 then raise exception 'Saját magadat nem tilthatod ki.'; end if;
  until := case when coalesce(p_minutes, 0) > 0 then now() + make_interval(mins => least(p_minutes, 525600)) end;
  update profiles set casino_banned_until = until, casino_ban_reason = case when until is null then null else nullif(left(btrim(coalesce(p_reason, '')), 200), '') end
   where id = p_user returning username into uname;
  if uname is null then raise exception 'Nincs ilyen felhasználó.'; end if;
  perform vault_note(case when until is null then 'kitiltás feloldva' else 'kaszinó kitiltás' end,
                     uname || case when until is null then '' else ' (' || p_minutes || ' perc' || coalesce(', ' || p_reason, '') || ')' end,
                     p_user, jsonb_build_object('minutes', p_minutes, 'reason', p_reason));
  perform notify(p_user, 'system', 'system',
                 case when until is null then '✅ Újra játszhatsz a kaszinóban' else '⛔ Ideiglenesen ki vagy tiltva a kaszinóból' end,
                 case when until is null then null else 'Eddig: ' || to_char(until at time zone 'Europe/Budapest', 'YYYY.MM.DD HH24:MI') || coalesce(' · ' || p_reason, '') end,
                 'casino', null, null, '{}'::jsonb);
  return jsonb_build_object('user', p_user, 'until', until);
end $$;

-- rendszerértesítés egy felhasználónak vagy mindenkinek
create or replace function public.vault_broadcast(p_user uuid, p_title text, p_body text default null)
returns int language plpgsql security definer set search_path = public as $$
declare n int := 0; r record;
begin
  perform require_admin();
  if coalesce(btrim(p_title), '') = '' then raise exception 'Adj meg címet.'; end if;
  for r in select id from profiles where p_user is null or id = p_user loop
    perform notify(r.id, 'system', 'system', '📣 ' || left(btrim(p_title), 110), left(btrim(p_body), 300), null, auth.uid(), null, '{}'::jsonb);
    n := n + 1;
  end loop;
  perform vault_note('rendszerértesítés', coalesce((select username from profiles where id = p_user), 'mindenki') || ': ' || p_title, p_user, null);
  return n;
end $$;

-- a szerencse-beállítás mostantól célponttal naplózódik
create or replace function public.admin_casino_rig(p_user uuid, p_mode text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uname text;
begin
  perform public.require_admin();
  select username into uname from public.profiles where id = p_user;
  if uname is null then raise exception 'Nincs ilyen felhasználó.'; end if;
  if nullif(p_mode, '') is null then
    delete from public.casino_rig where user_id = p_user;
  elsif p_mode in ('win', 'lose') then
    insert into public.casino_rig (user_id, mode, set_by) values (p_user, p_mode, auth.uid())
      on conflict (user_id) do update set mode = excluded.mode, set_by = excluded.set_by, updated_at = now();
  else raise exception 'Érvénytelen beállítás.'; end if;
  perform vault_note('szerencse', uname || ': ' || case p_mode when 'win' then 'mindig nyer' when 'lose' then 'mindig veszít' else 'normál' end,
                     p_user, jsonb_build_object('mode', nullif(p_mode, '')));
  return jsonb_build_object('user', p_user, 'mode', nullif(p_mode, ''));
end $$;

revoke all on function public.vault_overview(), public.vault_users(text, int), public.vault_user(uuid), public.vault_economy(),
  public.vault_monitor(), public.vault_game_set(text, boolean, bigint, bigint, text), public.vault_ban(uuid, int, text),
  public.vault_broadcast(uuid, text, text), public.admin_casino_rig(uuid, text) from public, anon;
grant execute on function public.vault_overview(), public.vault_users(text, int), public.vault_user(uuid), public.vault_economy(),
  public.vault_monitor(), public.vault_game_set(text, boolean, bigint, bigint, text), public.vault_ban(uuid, int, text),
  public.vault_broadcast(uuid, text, text), public.admin_casino_rig(uuid, text) to authenticated;

select 'ok' as eredmeny, (select count(*) from public.casino_game_config) as jatekok;
