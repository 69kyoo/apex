-- =====================================================================
--  024 — Képküldés a chatekben (Apex chat, kaszinó chat, privát üzenetek)
--  A képek a 'chat-images' tárolóba kerülnek: chat-images/<feladó id>/<fájl>.
--  Az üzenetbe csak a kép címe kerül ([img]<cím>), a kliens csak ebből a
--  tárolóból jelenít meg képet. Mindenki csak a saját mappájába tölthet fel,
--  és csak onnan törölhet. Max. 5 MB, csak kép (webp, jpeg, png, gif).
--
--  Előfeltétel: 008_profile_custom.sql (Storage be van kapcsolva)
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-images', 'chat-images', true, 5242880, array['image/webp', 'image/jpeg', 'image/png', 'image/gif'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png', 'image/gif'];

drop policy if exists "chat images read"       on storage.objects;
drop policy if exists "chat images insert own" on storage.objects;
drop policy if exists "chat images delete own" on storage.objects;
create policy "chat images read" on storage.objects for select
  using (bucket_id = 'chat-images');
create policy "chat images insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-images' and (storage.foldername(name))[1] = auth.uid()::text and not public.is_muted());
create policy "chat images delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'chat-images' and (storage.foldername(name))[1] = auth.uid()::text);

select 'ok' as eredmeny, (select count(*) from storage.buckets where id = 'chat-images') as tarolo;
