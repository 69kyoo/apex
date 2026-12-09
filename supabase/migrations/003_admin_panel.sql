-- =====================================================================
--  003 — Admin panel: felhasználókezelés, némítás, címkék, csatornák,
--        közlemények, statisztika, napló és "troll" események
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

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
