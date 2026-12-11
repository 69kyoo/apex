-- =====================================================================
--  022 · Privát üzenetek (DM)
--  Két ember közötti üzenetek. Csak a küldő és a címzett látja őket.
--  A némított felhasználó nem írhat. Valós időben érkeznek.
-- =====================================================================
create table if not exists public.direct_messages (
  id         bigint generated always as identity primary key,
  sender     uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  recipient  uuid not null references public.profiles(id) on delete cascade,
  content    text not null check (char_length(btrim(content)) between 1 and 1000),
  created_at timestamptz not null default now(),
  read_at    timestamptz,
  check (sender <> recipient)
);
create index if not exists dm_pair_idx on public.direct_messages (least(sender, recipient), greatest(sender, recipient), created_at desc);
create index if not exists dm_unread_idx on public.direct_messages (recipient) where read_at is null;

alter table public.direct_messages enable row level security;

drop policy if exists "dm read own" on public.direct_messages;
create policy "dm read own" on public.direct_messages for select to authenticated
  using (sender = auth.uid() or recipient = auth.uid());

drop policy if exists "dm send own" on public.direct_messages;
create policy "dm send own" on public.direct_messages for insert to authenticated
  with check (sender = auth.uid() and recipient <> auth.uid() and not public.is_muted());

revoke all on public.direct_messages from anon;
grant select, insert on public.direct_messages to authenticated;
-- update/delete nincs: az olvasottságot a dm_read függvény állítja

do $$
begin
  begin alter publication supabase_realtime add table public.direct_messages; exception when duplicate_object then null; end;
end $$;

-- Beszélgetések listája: partnerenként az utolsó üzenet és az olvasatlanok száma
create or replace function public.dm_threads()
returns table (peer uuid, last_content text, last_at timestamptz, last_from_me boolean, unread int)
language sql stable security definer set search_path = public as $$
  with mine as (
    select case when sender = auth.uid() then recipient else sender end as peer, *
    from public.direct_messages
    where sender = auth.uid() or recipient = auth.uid()
  ), last as (
    select distinct on (peer) peer, content, created_at, sender = auth.uid() as from_me
    from mine order by peer, created_at desc, id desc
  )
  select l.peer, l.content, l.created_at, l.from_me,
         (select count(*)::int from mine m where m.peer = l.peer and m.recipient = auth.uid() and m.read_at is null)
  from last l order by l.created_at desc
  limit 100;
$$;

-- Egy beszélgetés üzenetei (a legutóbbi p_limit darab, időrendben)
create or replace function public.dm_history(p_peer uuid, p_limit int default 80)
returns setof public.direct_messages
language sql stable security definer set search_path = public as $$
  select * from (
    select * from public.direct_messages
    where (sender = auth.uid() and recipient = p_peer) or (sender = p_peer and recipient = auth.uid())
    order by created_at desc, id desc
    limit least(greatest(coalesce(p_limit, 80), 1), 200)
  ) x order by created_at, id;
$$;

-- Olvasottnak jelöli, amit p_peer küldött nekem
create or replace function public.dm_read(p_peer uuid)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.direct_messages set read_at = now()
   where recipient = auth.uid() and sender = p_peer and read_at is null;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.dm_threads(), public.dm_history(uuid, int), public.dm_read(uuid) from public, anon;
grant execute on function public.dm_threads(), public.dm_history(uuid, int), public.dm_read(uuid) to authenticated;

select 'ok' as eredmeny, (select count(*) from pg_tables where tablename = 'direct_messages') as tabla;
