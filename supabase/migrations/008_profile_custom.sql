-- =====================================================================
--  008 — Profil személyre szabása
--  Megjelenített név, profilkép, bemutatkozás, státusz (emoji + szöveg),
--  profilkártya-szín. A felhasználó csak a SAJÁT profilját és csak
--  ezeket a mezőket módosíthatja (beosztást, címkét, némítást nem).
--
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

-- ---------- Új oszlopok ----------
alter table public.profiles add column if not exists display_name text;
alter table public.profiles add column if not exists avatar_url   text;
alter table public.profiles add column if not exists bio          text;
alter table public.profiles add column if not exists status_emoji text;
alter table public.profiles add column if not exists status_text  text;
alter table public.profiles add column if not exists banner_color text;

alter table public.profiles drop constraint if exists profiles_display_name_chk;
alter table public.profiles add  constraint profiles_display_name_chk check (display_name is null or char_length(display_name) between 1 and 32);
alter table public.profiles drop constraint if exists profiles_bio_chk;
alter table public.profiles add  constraint profiles_bio_chk check (bio is null or char_length(bio) <= 160);
alter table public.profiles drop constraint if exists profiles_status_emoji_chk;
alter table public.profiles add  constraint profiles_status_emoji_chk check (status_emoji is null or char_length(status_emoji) <= 8);
alter table public.profiles drop constraint if exists profiles_status_text_chk;
alter table public.profiles add  constraint profiles_status_text_chk check (status_text is null or char_length(status_text) <= 60);
alter table public.profiles drop constraint if exists profiles_banner_color_chk;
alter table public.profiles add  constraint profiles_banner_color_chk check (banner_color is null or banner_color ~ '^#[0-9a-fA-F]{6}$');
alter table public.profiles drop constraint if exists profiles_color_chk;
alter table public.profiles add  constraint profiles_color_chk check (color ~ '^#[0-9a-fA-F]{6}$') not valid;

-- ---------- Ellenőrzés mentéskor ----------
-- Szóközök rendbetétele, üres mező = nincs beállítva, a profilkép csak a saját
-- mappából jöhet, és a megjelenített név nem lehet más felhasználóneve
-- (ne lehessen valaki másnak kiadni magad).
create or replace function public.profile_before_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.display_name := nullif(btrim(regexp_replace(coalesce(new.display_name, ''), '\s+', ' ', 'g')), '');
  new.bio          := nullif(btrim(coalesce(new.bio, '')), '');
  new.status_emoji := nullif(btrim(coalesce(new.status_emoji, '')), '');
  new.status_text  := nullif(btrim(regexp_replace(coalesce(new.status_text, ''), '\s+', ' ', 'g')), '');
  new.avatar_url   := nullif(btrim(coalesce(new.avatar_url, '')), '');

  if new.display_name is distinct from old.display_name and new.display_name is not null then
    if lower(new.display_name) in ('apex rendszer', 'apex', 'rendszer', 'admin', 'adminisztrátor')
       or exists (select 1 from public.profiles p
                  where p.id <> new.id and lower(p.username) = lower(new.display_name)) then
      raise exception 'Ezt a megjelenített nevet nem használhatod.' using errcode = '22023';
    end if;
  end if;

  if new.avatar_url is distinct from old.avatar_url and new.avatar_url is not null
     and (new.avatar_url not like 'https://%'
          or position('/storage/v1/object/public/avatars/' || new.id::text || '/' in new.avatar_url) = 0) then
    raise exception 'Érvénytelen profilkép.' using errcode = '22023';
  end if;
  return new;
end $$;

drop trigger if exists profile_before_update on public.profiles;
create trigger profile_before_update
  before update on public.profiles
  for each row execute function public.profile_before_update();

-- ---------- Mit módosíthat a felhasználó saját magán ----------
revoke update on public.profiles from authenticated;
grant update (color, display_name, avatar_url, bio, status_emoji, status_text, banner_color)
  on public.profiles to authenticated;

-- ---------- Profilképek tárolója ----------
-- Nyilvános olvasás (a chatben mindenki látja), max 1 MB, csak kép.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = 1048576,
  allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'];

-- Mindenki csak a saját mappájába (avatars/<saját id>/...) tölthet fel és onnan törölhet.
drop policy if exists "avatars read"       on storage.objects;
drop policy if exists "avatars insert own" on storage.objects;
drop policy if exists "avatars update own" on storage.objects;
drop policy if exists "avatars delete own" on storage.objects;
create policy "avatars read" on storage.objects for select
  using (bucket_id = 'avatars');
create policy "avatars insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars update own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Admin panel: a megjelenített név és a profilkép is látszódjon ----------
create or replace function public.admin_users()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return coalesce((
    select json_agg(u order by u.created_at)
    from (
      select p.id, p.username, p.display_name, p.avatar_url, p.role, p.color, p.title, p.muted_until, p.created_at,
             (select count(*) from public.messages m where m.user_id = p.id) as messages,
             (select max(created_at) from public.messages m where m.user_id = p.id) as last_message
      from public.profiles p
    ) u), '[]'::json);
end $$;
