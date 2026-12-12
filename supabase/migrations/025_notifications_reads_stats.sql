-- =====================================================================
--  025 — Központi értesítések, olvasási visszajelzés („Látta”),
--        utolsó aktivitás, játékos-statisztikák, felhasználói beállítások
--
--  1) notifications: EGY közös értesítési tábla az egész oldalnak
--     (Apex chat, Kaszi chat, privát üzenetek, coin utalás, admin jóváírás).
--     Az olvasatlan értesítések csoportkulcs szerint összevonódnak
--     („3 új üzenet a #általános csatornán”), így nincs értesítés-áradat.
--     Az értesítéseket adatbázis-triggerek hozzák létre, a böngésző nem
--     tud hamis értesítést írni. Valós időben érkeznek (Realtime).
--  2) channel_reads: csatornánként ki meddig olvasott (vízjel).
--     Ebből látszik a saját üzeneteidnél, hogy kik látták.
--     A privát üzeneteknél a direct_messages.read_at a „Látta” időpontja.
--  3) user_activity: utolsó aktivitás. Mások csak durva kategóriát látnak
--     („Online”, „15 perce aktív”, „tegnap”), és ki is kapcsolható.
--  4) player_stats / player_list / profile_extra: valós statisztikák a
--     casino_rounds táblából (összehasonlításhoz, profilhoz).
--  5) user_settings: kaszinó-beállítások, értesítési és adatvédelmi
--     beállítások, felhasználónként, szerveroldalon tárolva.
--
--  Előfeltétel: 003, 005, 008, 018, 020, 021, 022 már lefutott.
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

-- =====================================================================
--  BEÁLLÍTÁSOK
-- =====================================================================
create table if not exists public.user_settings (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  casino     jsonb not null default '{}'::jsonb,
  notify     jsonb not null default '{}'::jsonb,
  privacy    jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.user_settings enable row level security;
revoke all on public.user_settings from anon, authenticated;

create or replace function public.settings_get()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('casino', casino, 'notify', notify, 'privacy', privacy, 'updated_at', updated_at)
                     from user_settings where user_id = auth.uid()),
                  jsonb_build_object('casino', '{}'::jsonb, 'notify', '{}'::jsonb, 'privacy', '{}'::jsonb, 'updated_at', null));
$$;

-- egy teljes szakasz felülírása (a kliens mindig a teljes objektumot küldi)
create or replace function public.settings_set(p_scope text, p_value jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  if p_scope not in ('casino', 'notify', 'privacy') then raise exception 'Ismeretlen beállítás-csoport.'; end if;
  if jsonb_typeof(p_value) is distinct from 'object' then raise exception 'Érvénytelen beállítás.'; end if;
  if octet_length(p_value::text) > 8192 then raise exception 'Túl sok beállítás.'; end if;
  insert into user_settings (user_id) values (uid) on conflict (user_id) do nothing;
  execute format('update public.user_settings set %I = $1, updated_at = now() where user_id = $2', p_scope) using p_value, uid;
  return settings_get();
end $$;

-- egy felhasználó egy beállítása (belső használatra)
create or replace function public.setting_of(p_user uuid, p_scope text, p_key text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case p_scope when 'notify' then s.notify -> p_key when 'privacy' then s.privacy -> p_key when 'casino' then s.casino -> p_key end
    from public.user_settings s where s.user_id = p_user;
$$;

-- =====================================================================
--  UTOLSÓ AKTIVITÁS
-- =====================================================================
create table if not exists public.user_activity (
  user_id      uuid primary key references public.profiles(id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  last_where   text
);
alter table public.user_activity enable row level security;
revoke all on public.user_activity from anon, authenticated;

-- szívverés: a böngésző pár percenként hívja, ha a lap látható (max. percenként ír)
create or replace function public.touch_presence(p_where text default null)
returns void language sql security definer set search_path = public as $$
  insert into user_activity (user_id, last_seen_at, last_where)
  select auth.uid(), now(), left(coalesce(p_where, 'app'), 16) where auth.uid() is not null
  on conflict (user_id) do update set last_seen_at = now(), last_where = excluded.last_where
   where user_activity.last_seen_at < now() - interval '50 seconds' or user_activity.last_where is distinct from excluded.last_where;
$$;

-- durva kategória: senki nem látja a pontos időpontot
create or replace function public.activity_bucket(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t timestamptz; mins int; hidden boolean;
begin
  hidden := coalesce((setting_of(p_user, 'privacy', 'show_activity'))::text = 'false', false) and p_user is distinct from auth.uid();
  if hidden then return jsonb_build_object('state', 'hidden'); end if;
  select last_seen_at into t from user_activity where user_id = p_user;
  if t is null then return jsonb_build_object('state', 'unknown'); end if;
  mins := floor(extract(epoch from now() - t) / 60);
  return case
    when mins < 3    then jsonb_build_object('state', 'online')
    when mins < 15   then jsonb_build_object('state', 'recent')
    when mins < 60   then jsonb_build_object('state', 'minutes', 'n', (mins / 5) * 5)
    when mins < 1440 and (t at time zone 'Europe/Budapest')::date = (now() at time zone 'Europe/Budapest')::date
                     then jsonb_build_object('state', 'hours', 'n', mins / 60)
    when (t at time zone 'Europe/Budapest')::date = (now() at time zone 'Europe/Budapest')::date - 1
                     then jsonb_build_object('state', 'yesterday')
    when mins < 10080 then jsonb_build_object('state', 'days', 'n', greatest(2, ((now() at time zone 'Europe/Budapest')::date - (t at time zone 'Europe/Budapest')::date)))
    when mins < 43200 then jsonb_build_object('state', 'weeks', 'n', mins / 10080)
    else jsonb_build_object('state', 'long')
  end;
end $$;

-- =====================================================================
--  ÉRTESÍTÉSEK
-- =====================================================================
create table if not exists public.notifications (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  kind        text not null check (kind ~ '^[a-z_]{2,20}$'),   -- dm, chat, mention, pay, coins, system, avatar...
  source      text not null check (source ~ '^[a-z_]{2,20}$'), -- apex, kaszi, dm, casino, system
  title       text not null check (char_length(title) <= 120),
  body        text check (char_length(body) <= 300),
  link        text check (char_length(link) <= 200),            -- 'dm:<uuid>', 'ch:<csatorna>', 'casino', 'avatar'...
  actor       uuid references public.profiles(id) on delete set null,
  group_key   text,                                             -- olvasatlan, azonos kulcsú értesítések összevonása
  meta        jsonb not null default '{}'::jsonb,
  count       int not null default 1,
  read_at     timestamptz,
  dismissed   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, updated_at desc);
create unique index if not exists notifications_group_unread_idx on public.notifications (user_id, group_key) where read_at is null and group_key is not null;
create index if not exists notifications_unread_idx on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;
drop policy if exists "notifications own" on public.notifications;
create policy "notifications own" on public.notifications for select to authenticated using (user_id = auth.uid());
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;   -- csak olvasás (Realtime-hoz); írni csak a függvények tudnak

do $$
begin
  begin alter publication supabase_realtime add table public.notifications; exception when duplicate_object then null; end;
end $$;

-- rövid, egysoros előnézet (képből „📷 Kép”)
create or replace function public.notif_preview(p_content text)
returns text language sql immutable as $$
  select case when p_content like '[img]%' then
              case when position(E'\n' in p_content) > 0 then '📷 ' || left(btrim(split_part(p_content, E'\n', 2)), 100) else '📷 Kép' end
         else left(btrim(regexp_replace(coalesce(p_content, ''), '\s+', ' ', 'g')), 140) end;
$$;

-- értesítés küldése (belső): olvasatlan, azonos csoportkulcsú értesítés esetén összevon
create or replace function public.notify(p_user uuid, p_kind text, p_source text, p_title text, p_body text,
                                         p_link text, p_actor uuid default null, p_group text default null, p_meta jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null then return; end if;
  -- a felhasználó kikapcsolhatja az egyes fajtákat (user_settings.notify.<kind> = false)
  if coalesce((setting_of(p_user, 'notify', p_kind))::text, 'true') = 'false' then return; end if;
  insert into notifications (user_id, kind, source, title, body, link, actor, group_key, meta)
  values (p_user, p_kind, p_source, left(p_title, 120), left(p_body, 300), left(p_link, 200), p_actor, p_group, coalesce(p_meta, '{}'::jsonb))
  on conflict (user_id, group_key) where read_at is null and group_key is not null
  do update set count = notifications.count + 1, title = excluded.title, body = excluded.body, actor = excluded.actor,
                meta = notifications.meta || excluded.meta, dismissed = false, updated_at = now();
end $$;

-- kliens API
create or replace function public.notif_list(p_limit int default 40, p_before timestamptz default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(n) || jsonb_build_object(
           'actor_name', coalesce(p.display_name, p.username), 'actor_color', p.color, 'actor_avatar', p.avatar_url)
           order by n.updated_at desc), '[]'::jsonb)
    from (select * from notifications
           where user_id = auth.uid() and not dismissed and (p_before is null or updated_at < p_before)
           order by updated_at desc limit least(greatest(coalesce(p_limit, 40), 1), 100)) n
    left join profiles p on p.id = n.actor;
$$;

create or replace function public.notif_unread()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'total', coalesce(sum(count), 0),
    'by_source', coalesce((select jsonb_object_agg(source, c) from (
        select source, sum(count) c from notifications where user_id = auth.uid() and read_at is null and not dismissed group by source) s), '{}'::jsonb))
    from notifications where user_id = auth.uid() and read_at is null and not dismissed;
$$;

create or replace function public.notif_read(p_ids bigint[])
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update notifications set read_at = now(), updated_at = now() where user_id = auth.uid() and id = any(p_ids) and read_at is null;
  get diagnostics n = row_count; return n;
end $$;

create or replace function public.notif_read_all()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update notifications set read_at = now(), updated_at = now() where user_id = auth.uid() and read_at is null;
  get diagnostics n = row_count; return n;
end $$;

-- egy beszélgetéshez tartozó értesítések olvasottnak jelölése (pl. 'dm:<id>', 'ch:altalanos')
create or replace function public.notif_read_link(p_link text)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update notifications set read_at = now(), updated_at = now()
   where user_id = auth.uid() and read_at is null and link = p_link;
  get diagnostics n = row_count; return n;
end $$;

-- elrejtés a listából (nem törlés: olvasottnak jelöli és elrejti)
create or replace function public.notif_dismiss(p_id bigint)
returns void language sql security definer set search_path = public as $$
  update notifications set dismissed = true, read_at = coalesce(read_at, now()), updated_at = now()
   where user_id = auth.uid() and id = p_id;
$$;

-- ---------- forrás 1: privát üzenet ----------
create or replace function public.notif_on_dm()
returns trigger language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  select coalesce(display_name, username) into nm from profiles where id = new.sender;
  perform notify(new.recipient, 'dm', 'dm', coalesce(nm, 'Valaki') || ' privát üzenetet küldött', notif_preview(new.content),
                 'dm:' || new.sender, new.sender, 'dm:' || new.sender, jsonb_build_object('msg', new.id));
  return null;
end $$;
drop trigger if exists direct_messages_notify on public.direct_messages;
create trigger direct_messages_notify after insert on public.direct_messages
  for each row execute function public.notif_on_dm();

-- ---------- forrás 2: csatorna üzenet (Apex chat és Kaszi chat) ----------
-- @említés: külön értesítés (nem vonódik össze). Egyéb üzenet: csatornánként
-- egy összevont értesítés. user_settings.notify.chat: 'all' | 'mentions' | 'none'
-- user_settings.notify.kaszi: ugyanez a kaszinó chatre.
create or replace function public.notif_on_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare ch public.channels; nm text; src text; pv text; r record; mode text;
begin
  if new.user_id is null then return null; end if;
  select * into ch from channels where id = new.channel_id;
  if ch.id is null then return null; end if;
  select coalesce(display_name, username) into nm from profiles where id = new.user_id;
  src := case when ch.id = 'kaszino' then 'kaszi' else 'apex' end;
  pv := notif_preview(new.content);
  for r in
    select p.id, p.username from profiles p join roles ro on ro.key = p.role
     where p.id <> new.user_id and ro.rank >= ch.min_rank
  loop
    if new.content ~* ('(^|[^A-Za-z0-9._-])@' || regexp_replace(r.username, '([.])', '\\\1', 'g') || '($|[^A-Za-z0-9._-])') then
      perform notify(r.id, 'mention', src, coalesce(nm, 'Valaki') || ' megemlített · #' || ch.name, pv,
                     'ch:' || ch.id, new.user_id, null, jsonb_build_object('channel', ch.id, 'msg', new.id));
    else
      mode := coalesce(setting_of(r.id, 'notify', case when src = 'kaszi' then 'kaszi' else 'chat' end) #>> '{}', 'all');
      if mode = 'all' then
        perform notify(r.id, 'chat', src, '#' || ch.name, coalesce(nm, 'Valaki') || ': ' || pv,
                       'ch:' || ch.id, new.user_id, 'ch:' || ch.id, jsonb_build_object('channel', ch.id, 'msg', new.id));
      end if;
    end if;
  end loop;
  return null;
end $$;
drop trigger if exists messages_notify on public.messages;
create trigger messages_notify after insert on public.messages
  for each row execute function public.notif_on_message();

-- ---------- forrás 3: coin utalás ----------
create or replace function public.notif_on_transfer()
returns trigger language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  if new.to_user is null then return null; end if;
  select coalesce(display_name, username) into nm from profiles where id = new.from_user;
  perform notify(new.to_user, 'pay', 'casino', '🪙 ' || coalesce(nm, 'Valaki') || ' coint küldött neked',
                 to_char(new.amount, 'FM999G999G999G999') || ' coin' || coalesce(' · „' || left(new.note, 80) || '”', ''),
                 'casino', new.from_user, null, jsonb_build_object('amount', new.amount));
  return null;
end $$;
drop trigger if exists casino_transfers_notify on public.casino_transfers;
create trigger casino_transfers_notify after insert on public.casino_transfers
  for each row execute function public.notif_on_transfer();

-- ---------- forrás 4: admin jóváírás / levonás ----------
create or replace function public.notif_on_admin_coins()
returns trigger language plpgsql security definer set search_path = public as $$
declare amt bigint := new.payout - new.bet;
begin
  perform notify(new.user_id, 'coins', 'casino',
                 case when amt >= 0 then '👑 Az admin coint írt jóvá neked' else '👑 Az admin coint vont le tőled' end,
                 case when amt >= 0 then '+' else '−' end || to_char(abs(amt), 'FM999G999G999G999') || ' coin',
                 'casino', null, null, jsonb_build_object('amount', amt));
  return null;
end $$;
drop trigger if exists casino_rounds_admin_notify on public.casino_rounds;
create trigger casino_rounds_admin_notify after insert on public.casino_rounds
  for each row when (new.game = 'admin') execute function public.notif_on_admin_coins();

-- =====================================================================
--  OLVASÁSI VISSZAJELZÉS — CSATORNÁK
-- =====================================================================
create table if not exists public.channel_reads (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  channel_id   text not null references public.channels(id) on delete cascade,
  last_read_id bigint not null default 0,
  read_at      timestamptz not null default now(),
  primary key (user_id, channel_id)
);
create index if not exists channel_reads_channel_idx on public.channel_reads (channel_id, last_read_id desc);
alter table public.channel_reads enable row level security;
-- olvasni bárki olvashatja, aki a csatornát látja (a "Látta" jelzéshez)
drop policy if exists "channel reads visible" on public.channel_reads;
create policy "channel reads visible" on public.channel_reads for select to authenticated
  using (exists (select 1 from public.channels c where c.id = channel_id));
revoke all on public.channel_reads from anon, authenticated;
grant select on public.channel_reads to authenticated;
do $$
begin
  begin alter publication supabase_realtime add table public.channel_reads; exception when duplicate_object then null; end;
end $$;

-- a böngésző csak akkor hívja, ha a csatorna ténylegesen látható és a legutolsó üzenet a képernyőn van
create or replace function public.chat_read(p_channel text, p_last_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); mx bigint; v bigint;
begin
  if uid is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  if not exists (select 1 from channels where id = p_channel and min_rank <= my_rank()) then raise exception 'Nincs ilyen csatorna.'; end if;
  select max(id) into mx from messages where channel_id = p_channel and id <= coalesce(p_last_id, 0);
  v := coalesce(mx, 0);
  insert into channel_reads (user_id, channel_id, last_read_id, read_at) values (uid, p_channel, v, now())
  on conflict (user_id, channel_id) do update set last_read_id = greatest(channel_reads.last_read_id, excluded.last_read_id),
         read_at = case when excluded.last_read_id > channel_reads.last_read_id then now() else channel_reads.read_at end
   where excluded.last_read_id > channel_reads.last_read_id;
  -- a csatorna összevont és @említés értesítései olvasottak lesznek
  update notifications set read_at = now(), updated_at = now()
   where user_id = uid and read_at is null and link = 'ch:' || p_channel
     and coalesce((meta->>'msg')::bigint, 0) <= v;
  return jsonb_build_object('channel', p_channel, 'last_read_id', v);
end $$;

-- kik meddig olvastak egy csatornában (a saját üzeneteid „Látta” jelzéséhez)
create or replace function public.chat_reads(p_channel text)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', r.user_id, 'last_read_id', r.last_read_id, 'read_at', r.read_at)), '[]'::jsonb)
    from channel_reads r
   where r.channel_id = p_channel and r.user_id <> auth.uid()
     and exists (select 1 from channels c where c.id = p_channel and c.min_rank <= my_rank());
$$;

-- olvasatlan üzenetek száma csatornánként (saját üzenet és rendszerüzenet nem számít)
create or replace function public.chat_unread()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(c.id, least(x.n, 99)) filter (where x.n > 0), '{}'::jsonb)
    from channels c
    cross join lateral (
      select count(*)::int n from (
        select 1 from messages m
         where m.channel_id = c.id and m.user_id is not null and m.user_id <> auth.uid()
           and m.id > coalesce((select last_read_id from channel_reads r where r.user_id = auth.uid() and r.channel_id = c.id),
                               (select coalesce(max(id), 0) from messages m2 where m2.channel_id = c.id
                                  and m2.created_at <= (select created_at from profiles where id = auth.uid())))
         limit 100) t) x
   where c.min_rank <= my_rank();
$$;

-- =====================================================================
--  OLVASÁSI VISSZAJELZÉS — PRIVÁT ÜZENETEK
--  A read_at oszlop már létezik (022). Az olvasás most az értesítéseket is
--  olvasottnak jelöli. A küldő a Realtime UPDATE eseményből látja a „Látta”-t.
-- =====================================================================
create or replace function public.dm_read(p_peer uuid)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.direct_messages set read_at = now()
   where recipient = auth.uid() and sender = p_peer and read_at is null;
  get diagnostics n = row_count;
  update public.notifications set read_at = now(), updated_at = now()
   where user_id = auth.uid() and read_at is null and link = 'dm:' || p_peer;
  return n;
end $$;
-- replica identity full: a Realtime UPDATE esemény a teljes sort küldi (a küldő RLS-e így ellenőrizhető)
alter table public.direct_messages replica identity full;

-- =====================================================================
--  JÁTÉKOS-STATISZTIKÁK
-- =====================================================================
create index if not exists casino_rounds_user_game_idx on public.casino_rounds (user_id, game);

-- rejtett-e a hívó elől (adminok a toplistákon rejtve vannak; magát és adminnak mindenkit lát)
create or replace function public.stats_hidden(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_user is distinct from auth.uid() and not public.is_admin() and public.casino_hidden(p_user);
$$;

create or replace function public.player_stats(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.profiles; w public.casino_wallets; s record; bw record; fav text; br jsonb;
begin
  if auth.uid() is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  select * into p from profiles where id = p_user;
  if p.id is null then raise exception 'Nincs ilyen játékos.'; end if;
  if stats_hidden(p_user) then raise exception 'Ennek a játékosnak a statisztikája rejtett.'; end if;
  select * into w from casino_wallets where user_id = p_user;
  select count(*) as rounds,
         count(*) filter (where payout > bet) as wins,
         count(*) filter (where payout < bet) as losses,
         count(*) filter (where payout = bet) as pushes,
         coalesce(sum(greatest(payout - bet, 0)), 0) as won,
         coalesce(sum(greatest(bet - payout, 0)), 0) as lost,
         coalesce(sum(bet), 0) as wagered,
         coalesce(max(case when bet > 0 then round(payout::numeric / bet, 2) end), 0) as best_mult,
         min(created_at) as first_at, max(created_at) as last_at
    into s from casino_rounds where user_id = p_user and casino_is_game(game) and bet > 0;
  select game, payout - bet as profit, created_at, round(payout::numeric / nullif(bet, 0), 2) as mult
    into bw from casino_rounds where user_id = p_user and casino_is_game(game) and bet > 0 and payout > bet
   order by payout - bet desc, created_at limit 1;
  select game into fav from casino_rounds where user_id = p_user and casino_is_game(game) and bet > 0
   group by game order by count(*) desc, max(created_at) desc limit 1;
  select coalesce(jsonb_agg(jsonb_build_object('game', game, 'rounds', n, 'net', net) order by n desc), '[]'::jsonb) into br
    from (select game, count(*) n, sum(payout - bet) net from casino_rounds
           where user_id = p_user and casino_is_game(game) and bet > 0 group by game) g;
  return jsonb_build_object(
    'id', p.id, 'username', p.username, 'display_name', p.display_name, 'color', p.color, 'avatar_url', p.avatar_url,
    'level', p.level, 'xp', p.xp,
    'balance', coalesce(w.balance, 1000),
    'total_won', s.won, 'total_lost', s.lost, 'net', s.won - s.lost, 'wagered', s.wagered,
    'rounds', s.rounds, 'wins', s.wins, 'losses', s.losses, 'pushes', s.pushes,
    'win_rate', case when s.rounds > 0 then round(s.wins::numeric * 100 / s.rounds, 1) else 0 end,
    'best_mult', s.best_mult,
    'biggest_win', case when bw.game is null then null else jsonb_build_object('amount', bw.profit, 'game', bw.game, 'at', bw.created_at, 'mult', bw.mult) end,
    'favorite_game', fav, 'games', br,
    'streak_days', case when w.last_daily >= (now() at time zone 'Europe/Budapest')::date - 1 then w.streak else 0 end,
    'first_played', s.first_at, 'last_played', s.last_at,
    'activity', activity_bucket(p_user));
end $$;

-- kereshető játékoslista az összehasonlításhoz
create or replace function public.player_list(p_query text default null, p_limit int default 50)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(t order by t.balance desc nulls last), '[]'::jsonb) from (
    select p.id, p.username, p.display_name, p.color, p.avatar_url, p.level,
           coalesce(w.balance, 1000) as balance,
           (select count(*) from casino_rounds r where r.user_id = p.id and casino_is_game(r.game) and r.bet > 0) as rounds
      from profiles p left join casino_wallets w on w.user_id = p.id
     where not stats_hidden(p.id)
       and (coalesce(btrim(p_query), '') = ''
            or p.username ilike '%' || btrim(p_query) || '%'
            or coalesce(p.display_name, '') ilike '%' || btrim(p_query) || '%')
     order by coalesce(w.balance, 1000) desc
     limit least(greatest(coalesce(p_limit, 50), 1), 200)) t;
$$;

-- a profilkártyára: utolsó aktivitás, legnagyobb nyerés, egyenleg
create or replace function public.profile_extra(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare bw record; bal bigint; n bigint;
begin
  if auth.uid() is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  if stats_hidden(p_user) then return jsonb_build_object('hidden', true, 'activity', activity_bucket(p_user)); end if;
  select game, payout - bet as profit, created_at, round(payout::numeric / nullif(bet, 0), 2) as mult into bw
    from casino_rounds where user_id = p_user and casino_is_game(game) and bet > 0 and payout > bet
   order by payout - bet desc, created_at limit 1;
  select balance into bal from casino_wallets where user_id = p_user;
  select count(*) into n from casino_rounds where user_id = p_user and casino_is_game(game) and bet > 0;
  return jsonb_build_object(
    'activity', activity_bucket(p_user),
    'balance', coalesce(bal, 1000),
    'rounds', n,
    'biggest_win', case when bw.game is null then null else jsonb_build_object('amount', bw.profit, 'game', bw.game, 'at', bw.created_at, 'mult', bw.mult) end);
end $$;

-- =====================================================================
--  JOGOK
-- =====================================================================
revoke all on function public.setting_of(uuid, text, text), public.notify(uuid, text, text, text, text, text, uuid, text, jsonb),
  public.notif_on_dm(), public.notif_on_message(), public.notif_on_transfer(), public.notif_on_admin_coins(),
  public.stats_hidden(uuid)
  from public, anon, authenticated;
revoke all on function public.settings_get(), public.settings_set(text, jsonb), public.touch_presence(text), public.activity_bucket(uuid),
  public.notif_list(int, timestamptz), public.notif_unread(), public.notif_read(bigint[]), public.notif_read_all(),
  public.notif_read_link(text), public.notif_dismiss(bigint), public.chat_read(text, bigint), public.chat_reads(text),
  public.chat_unread(), public.dm_read(uuid), public.player_stats(uuid), public.player_list(text, int), public.profile_extra(uuid)
  from public, anon;
grant execute on function public.settings_get(), public.settings_set(text, jsonb), public.touch_presence(text), public.activity_bucket(uuid),
  public.notif_list(int, timestamptz), public.notif_unread(), public.notif_read(bigint[]), public.notif_read_all(),
  public.notif_read_link(text), public.notif_dismiss(bigint), public.chat_read(text, bigint), public.chat_reads(text),
  public.chat_unread(), public.dm_read(uuid), public.player_stats(uuid), public.player_list(text, int), public.profile_extra(uuid)
  to authenticated;

select 'ok' as eredmeny,
       (select count(*) from pg_tables where schemaname = 'public' and tablename in ('notifications', 'channel_reads', 'user_activity', 'user_settings')) as uj_tablak;
