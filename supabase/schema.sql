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
  full_name    text not null check (char_length(full_name) between 3 and 80),
  employee_id  text unique check (employee_id ~ '^[0-9]{4,8}$'),
  email        text,
  role         text not null default 'operator' references public.roles(key),
  organization text not null default 'Debrecen Mfg',
  color        text not null default '#2f855a',
  created_at   timestamptz not null default now()
);

-- Regisztrációkor automatikusan létrejön a profil a megadott adatokból.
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
  insert into public.profiles (id, username, full_name, employee_id, email, role, color)
  values (
    new.id,
    coalesce(nullif(meta->>'username',''), split_part(new.email,'@',1)),
    coalesce(nullif(meta->>'full_name',''), split_part(new.email,'@',1)),
    nullif(meta->>'employee_id',''),
    new.email,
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

-- Belépés felhasználónévvel vagy törzsszámmal: visszaadja a hozzá tartozó e-mailt
create or replace function public.login_email(ident text)
returns text language sql stable security definer set search_path = public as $$
  select email from public.profiles
  where lower(username) = lower(trim(ident)) or employee_id = trim(ident)
  limit 1;
$$;

-- Regisztráció előtti ellenőrzés: szabad-e a felhasználónév / törzsszám
create or replace function public.is_available(p_username text, p_employee_id text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'username',    not exists (select 1 from public.profiles where lower(username) = lower(p_username)),
    'employee_id', not exists (select 1 from public.profiles where employee_id = p_employee_id)
  );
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
grant update (full_name, color) on public.profiles to authenticated;
grant select, insert, delete on public.messages to authenticated;
grant update (content, edited_at) on public.messages to authenticated;
grant select, insert, delete on public.message_reactions to authenticated;
grant select, insert on public.highscores to authenticated;
grant execute on function public.login_email(text), public.is_available(text, text) to anon, authenticated;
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
  ('minoseg',      null::uuid, 'Hibát találtál? Írd ide a munkaszámot (pl. LF003638117) és az azonosítót.'),
  ('muszakatadas', null::uuid, 'Az MVR fülön kitöltött ellenőrzések ide érkeznek.'),
  ('vezetoi',      null::uuid, 'Ezt a csatornát csak csoportvezetőtől felfelé látjátok. 🤫')
) as v(channel_id, user_id, content)
where not exists (select 1 from public.messages);
