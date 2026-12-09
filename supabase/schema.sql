-- =====================================================================
--  APEX — Supabase adatbázis séma
--  Futtatás: Supabase Dashboard → SQL Editor → New query → beilleszt → Run
--  Többször is lefuttatható (idempotens).
-- =====================================================================

-- ---------- Beosztások ----------
create table if not exists public.roles (
  key   text primary key,
  label text not null,
  rank  int  not null,           -- jogosultsági szint: nagyobb = több jog
  color text not null default '#6b7280',
  self_select boolean not null default true   -- regisztrációkor választható-e
);

insert into public.roles (key, label, rank, color, self_select) values
  ('operator',        'Operátor',        1, '#2f855a', true),
  ('technikus',       'Technikus',       2, '#2b6cb0', true),
  ('minosegellenor',  'Minőségellenőr',  2, '#c05621', true),
  ('folyamatmernok',  'Folyamatmérnök',  3, '#6b46c1', true),
  ('csoportvezeto',   'Csoportvezető',   4, '#b7791f', true),
  ('muszakvezeto',    'Műszakvezető',    5, '#c53030', true),
  ('admin',           'Adminisztrátor',  9, '#1a202c', false)
on conflict (key) do update
  set label = excluded.label, rank = excluded.rank, color = excluded.color, self_select = excluded.self_select;

-- ---------- Profilok (1:1 az auth.users-szel) ----------
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  username     text not null unique check (username ~ '^[A-Za-z0-9._-]{3,24}$'),
  role         text not null default 'operator' references public.roles(key),
  organization text not null default 'Debrecen Mfg',
  color        text not null default '#2f855a',
  created_at   timestamptz not null default now()
);

-- Csak felhasználónév + beosztás + szín. Nincs teljes név, törzsszám vagy e-mail.
-- (A Supabase belépéshez a kliens a felhasználónévből generál egy belső azonosítót:
--  <felhasznalonev>@apex.richardatkari.hu — ez nem valódi e-mail, sehol nem jelenik meg.)

-- Regisztrációkor automatikusan létrejön a profil.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  wanted_role text := coalesce(meta->>'role', 'operator');
  palette text[] := array['#2f855a','#2b6cb0','#c05621','#6b46c1','#b7791f','#c53030','#0f766e','#be185d'];
begin
  -- admin szerepet senki nem adhat magának
  if not exists (select 1 from public.roles r where r.key = wanted_role and r.self_select) then
    wanted_role := 'operator';
  end if;
  insert into public.profiles (id, username, role, color)
  values (
    new.id,
    coalesce(nullif(meta->>'username',''), split_part(new.email,'@',1)),
    wanted_role,
    palette[1 + floor(random()*array_length(palette,1))::int]
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- A bejelentkezett felhasználó jogosultsági szintje
create or replace function public.my_rank()
returns int language sql stable security definer set search_path = public as $$
  select coalesce((select r.rank from public.profiles p join public.roles r on r.key = p.role where p.id = auth.uid()), 0);
$$;

-- Regisztráció előtti ellenőrzés: szabad-e a felhasználónév
create or replace function public.is_available(p_username text)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.profiles where lower(username) = lower(p_username));
$$;

-- ---------- Csatornák ----------
create table if not exists public.channels (
  id          text primary key check (id ~ '^[a-z0-9-]{2,32}$'),
  name        text not null,
  description text,
  sort        int  not null default 100,
  min_rank    int  not null default 0
);

insert into public.channels (id, name, description, sort, min_rank) values
  ('altalanos',     'általános',      'Mindenkinek, mindenről',                 10, 0),
  ('91-szelektiv',  '91-szelektív',   'Szelektív forrasztó állomás',            20, 0),
  ('100-fa',        '100-fa',         'Végszerelés (Final Assembly)',           30, 0),
  ('minoseg',       'minőség',        'Hibák, eltérések, visszajelzések',       40, 0),
  ('muszakatadas',  'műszakátadás',   'Átadás-átvétel, MVR bejegyzések',        50, 0),
  ('vezetoi',       'vezetői',        'Csak csoportvezetőtől felfelé',          90, 4)
on conflict (id) do update
  set name = excluded.name, description = excluded.description, sort = excluded.sort, min_rank = excluded.min_rank;

-- ---------- Üzenetek ----------
create table if not exists public.messages (
  id         bigint generated always as identity primary key,
  channel_id text not null references public.channels(id) on delete cascade,
  user_id    uuid references public.profiles(id) on delete set null default auth.uid(),
  content    text not null check (char_length(content) between 1 and 2000),
  created_at timestamptz not null default now(),
  edited_at  timestamptz
);
create index if not exists messages_channel_created_idx on public.messages (channel_id, created_at desc);

create table if not exists public.message_reactions (
  message_id bigint not null references public.messages(id) on delete cascade,
  user_id    uuid   not null references public.profiles(id) on delete cascade default auth.uid(),
  emoji      text   not null check (char_length(emoji) between 1 and 8),
  primary key (message_id, user_id, emoji)
);
alter table public.message_reactions replica identity full;

-- ---------- Rejtett játék ranglista ----------
create table if not exists public.highscores (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  game       text not null default 'nyomvonal',
  score      int  not null check (score between 0 and 100000),
  created_at timestamptz not null default now()
);
create index if not exists highscores_game_score_idx on public.highscores (game, score desc);

-- =====================================================================
--  Jogosultságok (Row Level Security)
-- =====================================================================
alter table public.roles             enable row level security;
alter table public.profiles          enable row level security;
alter table public.channels          enable row level security;
alter table public.messages          enable row level security;
alter table public.message_reactions enable row level security;
alter table public.highscores        enable row level security;

drop policy if exists "roles readable" on public.roles;
create policy "roles readable" on public.roles for select to anon, authenticated using (true);

drop policy if exists "profiles readable" on public.profiles;
create policy "profiles readable" on public.profiles for select to authenticated using (true);
drop policy if exists "profiles self update" on public.profiles;
create policy "profiles self update" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "channels by rank" on public.channels;
create policy "channels by rank" on public.channels for select to authenticated
  using (min_rank <= public.my_rank());

drop policy if exists "messages readable" on public.messages;
create policy "messages readable" on public.messages for select to authenticated
  using (exists (select 1 from public.channels c where c.id = channel_id));
drop policy if exists "messages insert own" on public.messages;
create policy "messages insert own" on public.messages for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.channels c where c.id = channel_id));
drop policy if exists "messages update own" on public.messages;
create policy "messages update own" on public.messages for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "messages delete own or lead" on public.messages;
create policy "messages delete own or lead" on public.messages for delete to authenticated
  using (user_id = auth.uid() or public.my_rank() >= 5);

drop policy if exists "reactions readable" on public.message_reactions;
create policy "reactions readable" on public.message_reactions for select to authenticated using (true);
drop policy if exists "reactions insert own" on public.message_reactions;
create policy "reactions insert own" on public.message_reactions for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "reactions delete own" on public.message_reactions;
create policy "reactions delete own" on public.message_reactions for delete to authenticated using (user_id = auth.uid());

drop policy if exists "scores readable" on public.highscores;
create policy "scores readable" on public.highscores for select to authenticated using (true);
drop policy if exists "scores insert own" on public.highscores;
create policy "scores insert own" on public.highscores for insert to authenticated with check (user_id = auth.uid());

-- Táblaszintű jogok (a profilban a szerepkört NEM lehet saját kézzel átírni)
grant usage on schema public to anon, authenticated;
grant select on public.roles to anon, authenticated;
grant select on public.profiles, public.channels to authenticated;
revoke update on public.profiles from authenticated;
grant update (color) on public.profiles to authenticated;
grant select, insert, delete on public.messages to authenticated;
grant update (content, edited_at) on public.messages to authenticated;
grant select, insert, delete on public.message_reactions to authenticated;
grant select, insert on public.highscores to authenticated;
grant execute on function public.is_available(text) to anon, authenticated;
grant execute on function public.my_rank() to authenticated;

-- ---------- Valós idejű frissítés (Realtime) ----------
do $$
begin
  begin alter publication supabase_realtime add table public.messages;          exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.message_reactions; exception when duplicate_object then null; end;
end $$;

-- ---------- Nyitó rendszerüzenetek (csak ha még üres) ----------
insert into public.messages (channel_id, user_id, content)
select * from (values
  ('altalanos',    null::uuid, 'Üdv az Apexben! Írj **/help**-et a parancsokért. Az alkatrész-azonosítókra (pl. C951, U12) kattintva megmutatom őket a rajzon.'),
  ('91-szelektiv', null::uuid, 'A mai keret: **SK-2207-14**. Ellenőrizd a csatlakozó (J2) forraszfelületét a cián zónában.'),
  ('100-fa',       null::uuid, 'Végszerelés: a polaritásjelölt alkatrészeket (piros) kettős ellenőrzéssel szereld.'),
  ('minoseg',      null::uuid, 'Hibát találtál? Írd ide a munkaszámot (pl. LF003638117) és az alkatrész-azonosítót.'),
  ('muszakatadas', null::uuid, 'Az MVR fülön kitöltött ellenőrzések ide érkeznek.'),
  ('vezetoi',      null::uuid, 'Ezt a csatornát csak csoportvezetőtől felfelé látjátok. 🤫')
) as v(channel_id, user_id, content)
where not exists (select 1 from public.messages);

-- ---------- Profil kiegészítések ----------
alter table public.profiles add column if not exists title text check (char_length(title) <= 40);
alter table public.profiles add column if not exists muted_until timestamptz;

-- ---------- Segédfüggvények ----------
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.my_rank() >= 9;
$$;

create or replace function public.require_admin()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Nincs jogosultságod ehhez (csak adminisztrátor).' using errcode = '42501';
  end if;
end $$;

-- ---------- Napló ----------
create table if not exists public.admin_log (
  id         bigint generated always as identity primary key,
  actor      uuid references public.profiles(id) on delete set null,
  action     text not null,
  detail     text,
  created_at timestamptz not null default now()
);
create or replace function public.admin_note(p_action text, p_detail text)
returns void language sql security definer set search_path = public as $$
  insert into public.admin_log (actor, action, detail) values (auth.uid(), p_action, left(p_detail, 300));
$$;

-- ---------- Események (troll effektek, közlemény sáv, frissítés...) ----------
create table if not exists public.admin_events (
  id         bigint generated always as identity primary key,
  kind       text not null check (kind ~ '^[a-z_]{2,24}$'),
  target     uuid references public.profiles(id) on delete cascade,  -- null = mindenki
  payload    jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists admin_events_kind_idx on public.admin_events (kind, created_at desc);

alter table public.admin_log    enable row level security;
alter table public.admin_events enable row level security;

drop policy if exists "log admin only" on public.admin_log;
create policy "log admin only" on public.admin_log for select to authenticated using (public.is_admin());

drop policy if exists "events for me" on public.admin_events;
create policy "events for me" on public.admin_events for select to authenticated
  using (target is null or target = auth.uid() or public.is_admin());

grant select on public.admin_log, public.admin_events to authenticated;

do $$
begin
  begin alter publication supabase_realtime add table public.admin_events; exception when duplicate_object then null; end;
end $$;

-- ---------- Némított felhasználó nem írhat ----------
create or replace function public.is_muted()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select muted_until > now() from public.profiles where id = auth.uid()), false);
$$;

drop policy if exists "messages insert own" on public.messages;
create policy "messages insert own" on public.messages for insert to authenticated
  with check (user_id = auth.uid() and not public.is_muted()
              and exists (select 1 from public.channels c where c.id = channel_id));

-- =====================================================================
--  ADMIN FÜGGVÉNYEK (mind ellenőrzi, hogy a hívó admin-e)
-- =====================================================================

create or replace function public.admin_users()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return coalesce((
    select json_agg(u order by u.created_at)
    from (
      select p.id, p.username, p.role, p.color, p.title, p.muted_until, p.created_at,
             (select count(*) from public.messages m where m.user_id = p.id) as messages,
             (select max(created_at) from public.messages m where m.user_id = p.id) as last_message
      from public.profiles p
    ) u), '[]'::json);
end $$;

create or replace function public.admin_stats()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return json_build_object(
    'users',    (select count(*) from public.profiles),
    'messages', (select count(*) from public.messages),
    'today',    (select count(*) from public.messages where created_at >= date_trunc('day', now())),
    'muted',    (select count(*) from public.profiles where muted_until > now()),
    'events',   (select count(*) from public.admin_events where created_at >= now() - interval '1 day'),
    'hours',    (select json_agg(cnt order by g) from (
                   select g, count(m.id) as cnt
                   from generate_series(0, 23) g
                   left join public.messages m
                     on m.created_at >= now() - ((24 - g) * interval '1 hour')
                    and m.created_at <  now() - ((23 - g) * interval '1 hour')
                   group by g) t),
    'channels', (select coalesce(json_agg(c order by c.cnt desc), '[]') from (
                   select ch.id, ch.name, count(m.id) as cnt
                   from public.channels ch left join public.messages m on m.channel_id = ch.id
                   group by ch.id, ch.name) c),
    'top',      (select coalesce(json_agg(t), '[]') from (
                   select p.username, p.color, count(*) as cnt
                   from public.messages m join public.profiles p on p.id = m.user_id
                   group by p.username, p.color order by count(*) desc limit 5) t),
    'roles',    (select coalesce(json_agg(r order by r.rank), '[]') from (
                   select ro.key, ro.label, ro.color, ro.rank, count(p.id) as cnt
                   from public.roles ro left join public.profiles p on p.role = ro.key
                   group by ro.key, ro.label, ro.color, ro.rank) r)
  );
end $$;

create or replace function public.admin_set_role(p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare uname text;
begin
  perform public.require_admin();
  if not exists (select 1 from public.roles where key = p_role) then raise exception 'Ismeretlen beosztás.'; end if;
  if p_role <> 'admin' and exists (select 1 from public.profiles where id = p_user and role = 'admin')
     and (select count(*) from public.profiles where role = 'admin') <= 1 then
    raise exception 'Az utolsó adminisztrátort nem lehet lefokozni.';
  end if;
  update public.profiles set role = p_role where id = p_user returning username into uname;
  insert into public.admin_events (kind, target, payload, created_by) values ('profile', null, json_build_object('id', p_user)::jsonb, auth.uid());
  perform public.admin_note('beosztás', uname || ' → ' || p_role);
end $$;

create or replace function public.admin_set_title(p_user uuid, p_title text)
returns void language plpgsql security definer set search_path = public as $$
declare uname text;
begin
  perform public.require_admin();
  update public.profiles set title = nullif(left(trim(p_title), 40), '') where id = p_user returning username into uname;
  insert into public.admin_events (kind, target, payload, created_by) values ('profile', null, json_build_object('id', p_user)::jsonb, auth.uid());
  perform public.admin_note('címke', uname || ': ' || coalesce(nullif(trim(p_title), ''), '(törölve)'));
end $$;

create or replace function public.admin_mute(p_user uuid, p_minutes int)
returns void language plpgsql security definer set search_path = public as $$
declare uname text; until timestamptz;
begin
  perform public.require_admin();
  if p_user = auth.uid() and p_minutes > 0 then raise exception 'Saját magadat nem némíthatod le.'; end if;
  until := case when p_minutes > 0 then now() + make_interval(mins => least(p_minutes, 10080)) end;
  update public.profiles set muted_until = until where id = p_user returning username into uname;
  insert into public.admin_events (kind, target, payload, created_by)
    values ('muted', p_user, json_build_object('until', until, 'minutes', p_minutes)::jsonb, auth.uid());
  perform public.admin_note(case when p_minutes > 0 then 'némítás' else 'némítás feloldva' end,
                            uname || case when p_minutes > 0 then ' (' || p_minutes || ' perc)' else '' end);
end $$;

create or replace function public.admin_delete_user(p_user uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
declare uname text;
begin
  perform public.require_admin();
  if p_user = auth.uid() then raise exception 'Saját magadat nem törölheted.'; end if;
  select username into uname from public.profiles where id = p_user;
  if uname is null then raise exception 'Nincs ilyen felhasználó.'; end if;
  delete from auth.users where id = p_user;   -- a profil kaszkádolva törlődik, az üzenetei maradnak névtelenül
  perform public.admin_note('fiók törölve', uname);
end $$;

create or replace function public.admin_save_channel(p_id text, p_name text, p_description text, p_min_rank int, p_sort int)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  insert into public.channels (id, name, description, min_rank, sort)
  values (p_id, p_name, nullif(p_description, ''), coalesce(p_min_rank, 0), coalesce(p_sort, 100))
  on conflict (id) do update set name = excluded.name, description = excluded.description,
                                 min_rank = excluded.min_rank, sort = excluded.sort;
  insert into public.admin_events (kind, payload, created_by) values ('channels', '{}', auth.uid());
  perform public.admin_note('csatorna mentve', '#' || p_id);
end $$;

create or replace function public.admin_delete_channel(p_id text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if p_id = 'altalanos' then raise exception 'Az #általános csatorna nem törölhető.'; end if;
  delete from public.channels where id = p_id;
  insert into public.admin_events (kind, payload, created_by) values ('channels', '{}', auth.uid());
  perform public.admin_note('csatorna törölve', '#' || p_id);
end $$;

create or replace function public.admin_clear_channel(p_id text)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public.require_admin();
  delete from public.messages where channel_id = p_id;
  get diagnostics n = row_count;
  insert into public.messages (channel_id, user_id, content) values (p_id, null, '🧹 Az adminisztrátor kitakarította a csatornát.');
  insert into public.admin_events (kind, payload, created_by) values ('cleared', json_build_object('channel', p_id)::jsonb, auth.uid());
  perform public.admin_note('csatorna ürítve', '#' || p_id || ' (' || n || ' üzenet)');
  return n;
end $$;

create or replace function public.admin_announce(p_channel text, p_content text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  insert into public.messages (channel_id, user_id, content) values (p_channel, null, '📢 ' || left(p_content, 1990));
  perform public.admin_note('közlemény', '#' || p_channel || ': ' || p_content);
end $$;

-- Troll és egyéb élő események. A kliens csak ezeket a fajtákat ismeri.
create or replace function public.admin_event(p_kind text, p_target uuid, p_payload jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uname text;
begin
  perform public.require_admin();
  if p_kind not in ('banner','refresh','kick','quake','flip','barrel','mirror','invert','comic','cursor','rain',
                    'snow','disco','gravity','bsod','update','call','matrix','runaway','eyes','airhorn','duck',
                    'shout','popups','tiny','compliment','uwu','pirate','yoda','caps','medal','slowmo','typo') then
    raise exception 'Ismeretlen esemény: %', p_kind;
  end if;
  delete from public.admin_events where created_at < now() - interval '3 days' and kind <> 'banner';
  insert into public.admin_events (kind, target, payload, created_by) values (p_kind, p_target, coalesce(p_payload, '{}'), auth.uid());
  select username into uname from public.profiles where id = p_target;
  perform public.admin_note('esemény: ' || p_kind, coalesce(uname, 'mindenki'));
end $$;

-- Jogok: a függvényeket bárki bejelentkezett meghívhatja, de belül mind ellenőrzi az admin jogot.
revoke all on function public.require_admin(), public.admin_note(text, text) from public, anon, authenticated;
grant execute on function public.is_admin(), public.is_muted(), public.admin_users(), public.admin_stats(),
  public.admin_set_role(uuid, text), public.admin_set_title(uuid, text), public.admin_mute(uuid, int),
  public.admin_delete_user(uuid), public.admin_save_channel(text, text, text, int, int),
  public.admin_delete_channel(text), public.admin_clear_channel(text), public.admin_announce(text, text),
  public.admin_event(text, uuid, jsonb)
  to authenticated;
