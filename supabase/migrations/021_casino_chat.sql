-- =====================================================================
--  021 · Kaszinó chat
--  Külön nyilvános csatorna a kaszinó oldal lebegő chatdobozának.
--  A chat oldalon (app.html) nem jelenik meg a csatornalistában.
-- =====================================================================
insert into public.channels (id, name, description, sort, min_rank)
values ('kaszino', 'kaszinó', 'A kaszinó nyilvános chatje', 9999, 0)
on conflict (id) do nothing;

select 'ok' as eredmeny, (select count(*) from public.channels where id = 'kaszino') as csatorna;
