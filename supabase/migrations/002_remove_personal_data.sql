-- =====================================================================
--  002 — Teljes név, törzsszám és e-mail eltávolítása
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  A friss telepítéshez elég a supabase/schema.sql, ez a fájl a már
--  meglévő adatbázist hozza ugyanabba az állapotba.
-- =====================================================================

-- 1) Meglévő fiókok: a valódi e-mail helyére a felhasználónévből képzett
--    belső azonosító kerül, így a régi fiókok is felhasználónévvel lépnek be.
update auth.users u
   set email = lower(p.username) || '@apex.richardatkari.hu',
       raw_user_meta_data = jsonb_build_object('username', p.username, 'role', p.role)
  from public.profiles p
 where p.id = u.id;

update auth.identities i
   set identity_data = jsonb_build_object('sub', i.user_id::text, 'email', lower(p.username) || '@apex.richardatkari.hu', 'email_verified', true)
  from public.profiles p
 where p.id = i.user_id and i.provider = 'email';

-- 2) Profil oszlopok törlése
alter table public.profiles drop column if exists full_name;
alter table public.profiles drop column if exists employee_id;
alter table public.profiles drop column if exists email;

-- 3) Régi függvények törlése, új ellenőrző függvény
drop function if exists public.login_email(text);
drop function if exists public.is_available(text, text);

create or replace function public.is_available(p_username text)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.profiles where lower(username) = lower(p_username));
$$;
grant execute on function public.is_available(text) to anon, authenticated;

-- 4) Regisztrációs trigger: csak felhasználónév, beosztás, szín
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  wanted_role text := coalesce(meta->>'role', 'operator');
  palette text[] := array['#2f855a','#2b6cb0','#c05621','#6b46c1','#b7791f','#c53030','#0f766e','#be185d'];
begin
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

-- 5) Saját profilban csak a szín módosítható
revoke update on public.profiles from authenticated;
grant update (color) on public.profiles to authenticated;

-- 6) Rendszerüzenet szövegének frissítése
update public.messages
   set content = 'Hibát találtál? Írd ide a munkaszámot (pl. LF003638117) és az alkatrész-azonosítót.'
 where user_id is null and channel_id = 'minoseg';
