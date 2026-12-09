-- =====================================================================
--  004 — Regisztráció lezárása
--  A meglévő fiókok ugyanúgy be tudnak lépni, új fiókot viszont nem
--  lehet létrehozni. A tiltás az adatbázisban van, így a weboldal
--  megkerülésével (közvetlen API-hívással) sem lehet regisztrálni.
--
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
--
--  Később újranyitás (SQL Editorban):
--    update public.app_settings set signups_open = true;
--  Újra lezárás:
--    update public.app_settings set signups_open = false;
-- =====================================================================

-- ---------- Beállítások (egyetlen sor) ----------
create table if not exists public.app_settings (
  id            int primary key default 1 check (id = 1),
  signups_open  boolean not null default false
);
insert into public.app_settings (id, signups_open) values (1, false)
  on conflict (id) do update set signups_open = false;

alter table public.app_settings enable row level security;
-- Nincs policy: közvetlenül senki nem olvashatja/írhatja a böngészőből,
-- csak a lenti függvényen keresztül, illetve az SQL Editorból.

-- ---------- Nyitva van-e a regisztráció? (a weboldal ezt kérdezi le) ----------
create or replace function public.signups_open()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select signups_open from public.app_settings where id = 1), false);
$$;
grant execute on function public.signups_open() to anon, authenticated;

-- ---------- Tiltás: új felhasználó létrehozásának blokkolása ----------
create or replace function public.block_signups()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.signups_open() then
    raise exception 'A regisztráció jelenleg le van zárva.' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists block_signups on auth.users;
create trigger block_signups
  before insert on auth.users
  for each row execute function public.block_signups();
