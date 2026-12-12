-- =====================================================================
--  025 — Tulajdonosi fiók: Richard → „R”
--   · új oszlop: profiles.is_owner (csak az adatbázisból állítható)
--   · a felhasználónév-szabály egyetlen kivétele: „R” (1 betű)
--   · Richard fiókja: név „R”, adminisztrátor, tulajdonos
--   · a belépés ezután az „R” felhasználónévvel megy, a jelszó NEM változik
--  Futtatás: Supabase → SQL Editor → beilleszt → Run
-- =====================================================================

alter table public.profiles add column if not exists is_owner boolean not null default false;

-- a felhasználónév-szabály: 3–24 karakter, egyetlen kivétel az „R”
do $$
declare c text;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.profiles'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) ilike '%username%'
  loop
    execute format('alter table public.profiles drop constraint %I', c);
  end loop;
end $$;
alter table public.profiles add constraint profiles_username_check
  check (username ~ '^[A-Za-z0-9._-]{3,24}$' or username = 'R');

-- Richard → R
do $$
declare uid uuid; n int;
begin
  select count(*) into n from public.profiles where lower(username) = 'richard';
  if n = 0 then
    -- már átneveztük (újrafuttatás)
    select id into uid from public.profiles where username = 'R';
    if uid is null then raise exception 'Nincs „Richard” nevű felhasználó.'; end if;
  elsif n > 1 then
    raise exception 'Több „Richard” felhasználó is van, nem egyértelmű.';
  else
    select id into uid from public.profiles where lower(username) = 'richard';
  end if;

  update public.profiles set is_owner = false where is_owner and id <> uid;
  update public.profiles set username = 'R', is_owner = true, role = 'admin' where id = uid;

  update auth.users
     set email = 'r@apex.richardatkari.hu',
         raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('username', 'R', 'role', 'admin'),
         updated_at = now()
   where id = uid;
  update auth.identities
     set identity_data = coalesce(identity_data, '{}'::jsonb) || jsonb_build_object('email', 'r@apex.richardatkari.hu'),
         updated_at = now()
   where user_id = uid and provider = 'email';
end $$;

-- a felhasználók maguk nem állíthatják magukat tulajdonosnak (a régi oszlopszintű jog marad)
revoke update (is_owner) on public.profiles from authenticated, anon;

select 'ok' as eredmeny, username, role, is_owner,
       (select email from auth.users u where u.id = p.id) as belepes
  from public.profiles p where is_owner;
