-- =====================================================================
--  033 — Közösség és kaszinó-gazdaság
--   · közös heti cél (dinamikus célszám, 5 000 coin + 24 óra dupla XP)
--   · tevékenység-hírfolyam
--   · heti verseny (nettó nyereség, díj: 50 000 / 25 000 / 10 000)
--   · szavazások a chatben (/szavazas)
--   · „Köszi” pontok (naponta 3 adható)
--   · születésnap (ajándék 10 000 coin)
--   · csapatok (brigádok) csapat-ranglistával és csapatchattel
--   · profil-vendégkönyv
--   · progresszív jackpot (minden tét 1%-a a kasszából)
--   · heti aukció, ritka tárgyak, Hírességek fala
--   · saját statisztika
--   · közös blackjack-asztal (5 hely, valós időben)
--
--  Előfeltétel: 005, 012, 014, 018, 020, 025, 027
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

-- ---------------------------------------------------------------- segédek
create or replace function public.cm_me()
returns uuid language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  return auth.uid();
end $$;

-- a hét kezdete (hétfő 00:00, magyar idő); p_off = -1: előző hét
create or replace function public.cm_week0(p_off int default 0)
returns timestamptz language sql stable as $$
  select (date_trunc('week', now() at time zone 'Europe/Budapest') + make_interval(weeks => p_off)) at time zone 'Europe/Budapest';
$$;
create or replace function public.cm_today()
returns date language sql stable as $$ select (now() at time zone 'Europe/Budapest')::date; $$;

create or replace function public.cm_user(p uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', id, 'username', username, 'display_name', display_name, 'color', color, 'avatar_url', avatar_url)
    from profiles where id = p;
$$;

-- coin jóváírás valakinek (nem játék-kör, csak naplózzuk)
create or replace function public.cm_credit(p_user uuid, p_amount bigint, p_game text, p_detail jsonb default '{}'::jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare b bigint;
begin
  if p_amount <= 0 then return null; end if;
  insert into casino_wallets (user_id) values (p_user) on conflict (user_id) do nothing;
  update casino_wallets set balance = balance + p_amount, updated_at = now() where user_id = p_user returning balance into b;
  insert into casino_rounds (user_id, game, bet, payout, detail) values (p_user, p_game, 0, p_amount, p_detail);
  return b;
end $$;

-- coin levonás a bejelentkezett felhasználótól (vásárlás, licit) – nem számít tétnek
create or replace function public.cm_charge(p_amount bigint, p_game text, p_detail jsonb default '{}'::jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets;
begin
  if p_amount is null or p_amount < 1 then raise exception 'Érvénytelen összeg.'; end if;
  w := casino_wallet_lock();
  if w.balance < p_amount then
    raise exception 'Nincs elég coinod: % coin kell, neked % van.', to_char(p_amount, 'FM999G999G999G999'), to_char(w.balance, 'FM999G999G999G999');
  end if;
  update casino_wallets set balance = balance - p_amount, updated_at = now() where user_id = w.user_id returning balance into w.balance;
  insert into casino_rounds (user_id, game, bet, payout, detail) values (w.user_id, p_game, p_amount, 0, p_detail);
  return w.balance;
end $$;

-- ---------------------------------------------------------------- hírfolyam
create table if not exists public.cm_feed (
  id         bigint generated always as identity primary key,
  kind       text not null,
  user_id    uuid references public.profiles(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists cm_feed_created_idx on public.cm_feed (created_at desc);

create or replace function public.cm_post(p_kind text, p_user uuid, p_data jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into cm_feed (kind, user_id, data) values (p_kind, p_user, coalesce(p_data, '{}'::jsonb));
  if random() < 0.02 then delete from cm_feed where created_at < now() - interval '45 days'; end if;
end $$;

-- ---------------------------------------------------------------- jutalmak, ritka tárgyak
create or replace function public.cm_rare_defs()
returns jsonb language sql immutable as $$
  select '[
    {"id":"r_cigar","i":"🚬","n":"Seszták szivarja","p":150000,"d":"Kubai, félig elszívva. Állítólag még meleg."},
    {"id":"r_crown","i":"👑","n":"Arany korona","p":300000,"d":"Nem a tied, de jól áll."},
    {"id":"r_yacht","i":"🛥️","n":"Jacht-makett","p":600000,"d":"1:100 arányban. Az eredeti 30 méteres."},
    {"id":"r_ring","i":"💍","n":"Gyémánt pecsétgyűrű","p":1200000,"d":"Csókolni lehet, viselni muszáj."},
    {"id":"r_unicorn","i":"🦄","n":"Arany egyszarvú","p":2500000,"d":"Ritkább, mint egy nyerő hét."},
    {"id":"r_rocket","i":"🚀","n":"Holdrakéta","p":5000000,"d":"Ha minden coinod elfogyott, legalább menekülni tudsz."},
    {"id":"r_planet","i":"🪐","n":"Saját bolygó","p":10000000,"d":"A végső státuszszimbólum. Senkinek sincs. Még."},
    {"id":"x_meteor","i":"☄️","n":"Meteor-szilánk","p":null,"d":"Csak aukción szerezhető."},
    {"id":"x_dragon","i":"🐉","n":"Sárkánytojás","p":null,"d":"Csak aukción szerezhető."},
    {"id":"x_phoenix","i":"🔥","n":"Főnixtoll","p":null,"d":"Csak aukción szerezhető."},
    {"id":"x_galaxy","i":"🌌","n":"Zsebgalaxis","p":null,"d":"Csak aukción szerezhető."},
    {"id":"x_kraken","i":"🦑","n":"Kraken-csáp","p":null,"d":"Csak aukción szerezhető."},
    {"id":"x_sphinx","i":"🗿","n":"A Kőfej","p":null,"d":"Csak aukción szerezhető."},
    {"id":"x_clover","i":"🍀","n":"Négylevelű lóhere","p":null,"d":"Csak aukción szerezhető."},
    {"id":"x_crystal","i":"🔮","n":"Jóskristály","p":null,"d":"Csak aukción szerezhető."}
  ]'::jsonb;
$$;

create table if not exists public.cm_rare_owned (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  item        text not null,
  how         text not null default 'shop',
  price       bigint not null default 0,
  acquired_at timestamptz not null default now(),
  primary key (user_id, item)
);

create or replace function public.cm_rare_shop()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := cm_me();
begin
  return (select jsonb_agg(d || jsonb_build_object(
            'owned', exists (select 1 from cm_rare_owned o where o.user_id = uid and o.item = d->>'id'),
            'owners', (select count(*) from cm_rare_owned o where o.item = d->>'id')) order by ord)
            from jsonb_array_elements(cm_rare_defs()) with ordinality as t(d, ord));
end $$;

create or replace function public.cm_rare_buy(p_item text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); d jsonb; b bigint;
begin
  select x into d from jsonb_array_elements(cm_rare_defs()) x where x->>'id' = p_item;
  if d is null then raise exception 'Nincs ilyen tárgy.'; end if;
  if d->>'p' is null then raise exception 'Ez a tárgy csak aukción szerezhető meg.'; end if;
  if exists (select 1 from cm_rare_owned where user_id = uid and item = p_item) then raise exception 'Ez már a tiéd.'; end if;
  b := cm_charge((d->>'p')::bigint, 'rare', jsonb_build_object('item', p_item));
  insert into cm_rare_owned (user_id, item, how, price) values (uid, p_item, 'shop', (d->>'p')::bigint);
  perform cm_post('rare', uid, jsonb_build_object('item', p_item, 'price', (d->>'p')::bigint));
  return jsonb_build_object('balance', b, 'item', d);
end $$;

-- ---------------------------------------------------------------- közös heti cél
create table if not exists public.cm_goal_weeks (
  week   date primary key,
  target int not null
);
create table if not exists public.cm_goal_claims (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  week       date not null,
  reward     bigint not null,
  claimed_at timestamptz not null default now(),
  primary key (user_id, week)
);

create or replace function public.cm_goal_reward() returns bigint language sql immutable as $$ select 5000::bigint; $$;

-- a heti célszám: a múlt heti körszám 1,2-szerese (300 és 20 000 között), 50-re kerekítve
create or replace function public.cm_goal_target()
returns int language plpgsql security definer set search_path = public as $$
declare wk date := cm_week0()::date; t int; last int;
begin
  select target into t from cm_goal_weeks where week = wk;
  if t is not null then return t; end if;
  select count(*) into last from casino_rounds
   where casino_is_game(game) and bet >= 10 and created_at >= cm_week0(-1) and created_at < cm_week0();
  t := greatest(300, least(20000, ceil(last * 1.2 / 50.0)::int * 50));
  insert into cm_goal_weeks (week, target) values (wk, t) on conflict (week) do nothing;
  select target into t from cm_goal_weeks where week = wk;
  return t;
end $$;

create or replace function public.cm_goal()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); t int; done bigint; mine bigint; ppl bigint; top jsonb; cl boolean; boost timestamptz;
begin
  t := cm_goal_target();
  select count(*), count(*) filter (where user_id = uid), count(distinct user_id) into done, mine, ppl
    from casino_rounds where casino_is_game(game) and bet >= 10 and created_at >= cm_week0();
  select coalesce(jsonb_agg(x order by (x->>'n')::int desc), '[]') into top from (
    select cm_user(user_id) || jsonb_build_object('n', count(*)) as x
      from casino_rounds where casino_is_game(game) and bet >= 10 and created_at >= cm_week0() and not casino_hidden(user_id)
     group by user_id order by count(*) desc limit 5) s;
  cl := exists (select 1 from cm_goal_claims where user_id = uid and week = cm_week0()::date);
  select max(claimed_at) + interval '24 hours' into boost from cm_goal_claims where user_id = uid;
  return jsonb_build_object('target', t, 'done', done, 'mine', mine, 'people', ppl, 'top', top,
    'reward', cm_goal_reward(), 'claimed', cl, 'reached', done >= t, 'ends_at', cm_week0(1),
    'boost_until', case when boost > now() then boost end);
end $$;

create or replace function public.cm_goal_claim()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); g jsonb; b bigint;
begin
  g := cm_goal();
  if not (g->>'reached')::boolean then raise exception 'A közös cél még nincs meg. Pörgessetek tovább!'; end if;
  if (g->>'mine')::int < 1 then raise exception 'A jutalom azoké, akik a héten legalább egy kört játszottak (min. 10 coin tét).'; end if;
  if (g->>'claimed')::boolean then raise exception 'Ezt a jutalmat már felvetted.'; end if;
  insert into cm_goal_claims (user_id, week, reward) values (uid, cm_week0()::date, cm_goal_reward());
  b := cm_credit(uid, cm_goal_reward(), 'goal', jsonb_build_object('week', cm_week0()::date));
  if not exists (select 1 from cm_feed where kind = 'goal' and created_at >= cm_week0()) then
    perform cm_post('goal', null, jsonb_build_object('target', g->'target'));
  end if;
  return jsonb_build_object('balance', b, 'reward', cm_goal_reward(), 'boost_until', now() + interval '24 hours');
end $$;

-- dupla XP 24 óráig a heti cél jutalmának felvétele után
create or replace function public.cm_xp_boost(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from cm_goal_claims where user_id = p_user and claimed_at > now() - interval '24 hours');
$$;

create or replace function public.level_on_round()
returns trigger language plpgsql security definer set search_path = public as $$
declare gain bigint; old_lvl int; new_xp bigint; new_lvl int; l int; total bigint := 0;
begin
  gain := level_xp_for(new.bet, new.payout);
  if gain <= 0 then return new; end if;
  if cm_xp_boost(new.user_id) then gain := gain * 2; end if;
  select level, xp + gain into old_lvl, new_xp from profiles where id = new.user_id for update;
  if not found then return new; end if;
  select lvl into new_lvl from level_of(new_xp);
  update profiles set xp = new_xp, level = new_lvl where id = new.user_id;
  if new_lvl > old_lvl then
    for l in old_lvl + 1 .. new_lvl loop
      insert into level_events (user_id, level, reward) values (new.user_id, l, level_reward(l));
      total := total + level_reward(l);
    end loop;
    update casino_wallets set balance = balance + total, updated_at = now() where user_id = new.user_id;
    insert into casino_rounds (user_id, game, bet, payout, detail)
      values (new.user_id, 'levelup', 0, total, jsonb_build_object('from', old_lvl, 'to', new_lvl));
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- heti verseny
create table if not exists public.cm_tourney_claims (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  week       date not null,
  place      int not null,
  reward     bigint not null,
  created_at timestamptz not null default now(),
  primary key (user_id, week)
);

create or replace function public.cm_tourney_prizes() returns bigint[] language sql immutable as $$ select array[50000, 25000, 10000]::bigint[]; $$;

-- egy hét ranglistája: nettó nyereség a játékokban (legalább 10 kör kell)
create or replace function public.cm_tourney_board(p_off int)
returns table (user_id uuid, net bigint, rounds bigint, place bigint) language sql stable security definer set search_path = public as $$
  select user_id, net, rounds, row_number() over (order by net desc, rounds desc) as place from (
    select user_id, sum(payout - bet)::bigint as net, count(*) as rounds
      from casino_rounds
     where casino_is_game(game) and created_at >= cm_week0(p_off) and created_at < cm_week0(p_off + 1)
       and not casino_hidden(user_id)
     group by user_id having count(*) >= 10) s;
$$;

create or replace function public.cm_tourney()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); pz bigint[] := cm_tourney_prizes();
begin
  return jsonb_build_object(
    'prizes', to_jsonb(pz), 'ends_at', cm_week0(1), 'min_rounds', 10,
    'top', (select coalesce(jsonb_agg(cm_user(b.user_id) || jsonb_build_object('net', b.net, 'rounds', b.rounds, 'place', b.place) order by b.place), '[]')
              from cm_tourney_board(0) b where b.place <= 10),
    'me', (select jsonb_build_object('net', b.net, 'rounds', b.rounds, 'place', b.place) from cm_tourney_board(0) b where b.user_id = uid),
    'my_rounds', (select count(*) from casino_rounds where user_id = uid and casino_is_game(game) and created_at >= cm_week0()),
    'last', (select coalesce(jsonb_agg(cm_user(b.user_id) || jsonb_build_object('net', b.net, 'place', b.place,
               'claimed', exists (select 1 from cm_tourney_claims c where c.user_id = b.user_id and c.week = cm_week0(-1)::date)) order by b.place), '[]')
              from cm_tourney_board(-1) b where b.place <= 3),
    'wins', (select count(*) from cm_tourney_claims where user_id = uid and place = 1));
end $$;

create or replace function public.cm_tourney_claim()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); pl bigint; amt bigint; b bigint;
begin
  select place into pl from cm_tourney_board(-1) where user_id = uid;
  if pl is null or pl > 3 then raise exception 'A múlt heti versenyen nem voltál dobogós.'; end if;
  if exists (select 1 from cm_tourney_claims where user_id = uid and week = cm_week0(-1)::date) then raise exception 'Ezt a díjat már felvetted.'; end if;
  amt := (cm_tourney_prizes())[pl];
  insert into cm_tourney_claims (user_id, week, place, reward) values (uid, cm_week0(-1)::date, pl, amt);
  b := cm_credit(uid, amt, 'tourney', jsonb_build_object('place', pl));
  perform cm_post('tourney', uid, jsonb_build_object('place', pl, 'reward', amt));
  return jsonb_build_object('balance', b, 'reward', amt, 'place', pl);
end $$;

-- ---------------------------------------------------------------- szavazás
create table if not exists public.cm_polls (
  id         bigint generated always as identity primary key,
  author     uuid not null references public.profiles(id) on delete cascade,
  question   text not null,
  options    jsonb not null,
  created_at timestamptz not null default now(),
  closes_at  timestamptz not null default now() + interval '3 days'
);
create table if not exists public.cm_poll_votes (
  poll_id bigint not null references public.cm_polls(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  choice  int not null,
  primary key (poll_id, user_id)
);

create or replace function public.cm_poll_create(p_question text, p_options text[])
returns bigint language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); q text := btrim(coalesce(p_question, '')); opts jsonb; id bigint;
begin
  if length(q) < 3 or length(q) > 200 then raise exception 'A kérdés 3–200 karakter legyen.'; end if;
  select jsonb_agg(left(btrim(o), 80) order by n) into opts from unnest(p_options) with ordinality as t(o, n) where btrim(o) <> '';
  if opts is null or jsonb_array_length(opts) < 2 or jsonb_array_length(opts) > 6 then raise exception 'Legalább 2, legfeljebb 6 válaszlehetőség kell.'; end if;
  if (select count(*) from cm_polls where author = uid and created_at > now() - interval '1 day') >= 10 then raise exception 'Ma már elég szavazást indítottál (napi 10).'; end if;
  insert into cm_polls (author, question, options) values (uid, q, opts) returning cm_polls.id into id;
  return id;
end $$;

create or replace function public.cm_poll_get(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := cm_me(); p public.cm_polls;
begin
  select * into p from cm_polls where id = p_id;
  if p.id is null then return null; end if;
  return jsonb_build_object('id', p.id, 'question', p.question, 'options', p.options, 'author', cm_user(p.author),
    'closed', p.closes_at < now(), 'closes_at', p.closes_at,
    'counts', (select jsonb_agg((select count(*) from cm_poll_votes v where v.poll_id = p.id and v.choice = i - 1) order by i)
                 from generate_series(1, jsonb_array_length(p.options)) i),
    'voters', (select coalesce(jsonb_object_agg(choice, names), '{}') from (
                 select v.choice, jsonb_agg(coalesce(nullif(pr.display_name, ''), pr.username) order by pr.username) as names
                   from cm_poll_votes v join profiles pr on pr.id = v.user_id where v.poll_id = p.id group by v.choice) s),
    'total', (select count(*) from cm_poll_votes where poll_id = p.id),
    'mine', (select choice from cm_poll_votes where poll_id = p.id and user_id = uid));
end $$;

create or replace function public.cm_poll_vote(p_id bigint, p_choice int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); p public.cm_polls;
begin
  select * into p from cm_polls where id = p_id;
  if p.id is null then raise exception 'Ez a szavazás már nem létezik.'; end if;
  if p.closes_at < now() then raise exception 'Ez a szavazás már lezárult.'; end if;
  if p_choice < 0 or p_choice >= jsonb_array_length(p.options) then raise exception 'Érvénytelen válasz.'; end if;
  insert into cm_poll_votes (poll_id, user_id, choice) values (p_id, uid, p_choice)
    on conflict (poll_id, user_id) do update set choice = excluded.choice;
  return cm_poll_get(p_id);
end $$;

-- ---------------------------------------------------------------- köszi pontok
create table if not exists public.cm_kudos (
  giver      uuid not null references public.profiles(id) on delete cascade,
  receiver   uuid not null references public.profiles(id) on delete cascade,
  day        date not null,
  created_at timestamptz not null default now(),
  primary key (giver, receiver, day)
);
create index if not exists cm_kudos_receiver_idx on public.cm_kudos (receiver);

create or replace function public.cm_kudos_give(p_to uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); d date := cm_today(); used int;
begin
  if p_to = uid then raise exception 'Magadnak nem adhatsz köszit. 😄'; end if;
  if not exists (select 1 from profiles where id = p_to) then raise exception 'Ez a felhasználó nem létezik.'; end if;
  if exists (select 1 from cm_kudos where giver = uid and receiver = p_to and day = d) then raise exception 'Ma már adtál neki köszit.'; end if;
  select count(*) into used from cm_kudos where giver = uid and day = d;
  if used >= 3 then raise exception 'Ma már kiosztottad mind a 3 köszit. Holnap újra lehet.'; end if;
  insert into cm_kudos (giver, receiver, day) values (uid, p_to, d);
  perform notify(p_to, 'kudos', 'apex', '🙏 ' || pname(uid) || ' köszit küldött neked', 'Valaki értékeli, amit csinálsz.', 'cm:kudos', uid, null, '{}'::jsonb);
  perform cm_post('kudos', uid, jsonb_build_object('to', cm_user(p_to)));
  return jsonb_build_object('total', (select count(*) from cm_kudos where receiver = p_to), 'left', 2 - used);
end $$;

-- ---------------------------------------------------------------- születésnap
alter table public.profiles add column if not exists birthday date;   -- csak hónap-nap számít (az év mindig 2000)
create table if not exists public.cm_bday_claims (
  user_id uuid not null references public.profiles(id) on delete cascade,
  year    int not null,
  primary key (user_id, year)
);
create or replace function public.cm_bday_gift() returns bigint language sql immutable as $$ select 10000::bigint; $$;

create or replace function public.cm_is_bday(p date)
returns boolean language sql stable as $$
  select p is not null and extract(month from p) = extract(month from cm_today()) and extract(day from p) = extract(day from cm_today());
$$;

create or replace function public.cm_bday_set(p_month int, p_day int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); d date;
begin
  if p_month is null or p_day is null then update profiles set birthday = null where id = uid; return jsonb_build_object('birthday', null); end if;
  begin d := make_date(2000, p_month, p_day); exception when others then raise exception 'Érvénytelen dátum.'; end;
  if exists (select 1 from profiles where id = uid and birthday is not null and birthday <> d)
     and exists (select 1 from cm_bday_claims where user_id = uid and year = extract(year from cm_today())::int) then
    raise exception 'Idén már megkaptad a születésnapi ajándékot, ezért idén már nem módosíthatod a dátumot.';
  end if;
  update profiles set birthday = d where id = uid;
  return jsonb_build_object('birthday', to_char(d, 'MM-DD'), 'today', cm_is_bday(d));
end $$;

create or replace function public.cm_bday()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); p public.profiles;
begin
  select * into p from profiles where id = uid;
  return jsonb_build_object(
    'birthday', to_char(p.birthday, 'MM-DD'),
    'today', cm_is_bday(p.birthday),
    'claimable', cm_is_bday(p.birthday) and not exists (select 1 from cm_bday_claims where user_id = uid and year = extract(year from cm_today())::int),
    'gift', cm_bday_gift(),
    'celebrants', (select coalesce(jsonb_agg(cm_user(id)), '[]') from profiles where cm_is_bday(birthday)),
    'upcoming', (select coalesce(jsonb_agg(cm_user(id) || jsonb_build_object('date', to_char(birthday, 'MM-DD')) order by nd), '[]') from (
                   select id, birthday, make_date(extract(year from cm_today())::int + case when to_char(birthday, 'MM-DD') <= to_char(cm_today(), 'MM-DD') then 1 else 0 end,
                          extract(month from birthday)::int, case when to_char(birthday, 'MM-DD') = '02-29' then 28 else extract(day from birthday)::int end) as nd
                     from profiles where birthday is not null and not cm_is_bday(birthday)) s where nd <= cm_today() + 30));
end $$;

create or replace function public.cm_bday_claim()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); p public.profiles; b bigint; y int := extract(year from cm_today())::int;
begin
  select * into p from profiles where id = uid;
  if not cm_is_bday(p.birthday) then raise exception 'Ma nem a születésnapod van.'; end if;
  if exists (select 1 from cm_bday_claims where user_id = uid and year = y) then raise exception 'Az idei ajándékot már megkaptad.'; end if;
  insert into cm_bday_claims (user_id, year) values (uid, y);
  b := cm_credit(uid, cm_bday_gift(), 'bday', jsonb_build_object('year', y));
  perform cm_post('bday', uid, '{}'::jsonb);
  return jsonb_build_object('balance', b, 'gift', cm_bday_gift());
end $$;

-- ---------------------------------------------------------------- csapatok
create table if not exists public.cm_teams (
  id         bigint generated always as identity primary key,
  name       text not null,
  emoji      text not null default '⚑',
  color      text not null default '#2f855a',
  owner      uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists cm_teams_name_idx on public.cm_teams (lower(name));
create table if not exists public.cm_team_members (
  user_id   uuid primary key references public.profiles(id) on delete cascade,
  team_id   bigint not null references public.cm_teams(id) on delete cascade,
  joined_at timestamptz not null default now()
);
create table if not exists public.cm_team_msgs (
  id         bigint generated always as identity primary key,
  team_id    bigint not null references public.cm_teams(id) on delete cascade,
  user_id    uuid references public.profiles(id) on delete set null,
  content    text not null,
  created_at timestamptz not null default now()
);
create index if not exists cm_team_msgs_idx on public.cm_team_msgs (team_id, id desc);

create or replace function public.cm_team_cost() returns bigint language sql immutable as $$ select 10000::bigint; $$;
create or replace function public.cm_team_max() returns int language sql immutable as $$ select 6; $$;

create or replace function public.cm_team_list()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := cm_me();
begin
  return jsonb_build_object(
    'mine', (select team_id from cm_team_members where user_id = uid),
    'cost', cm_team_cost(), 'max', cm_team_max(), 'ends_at', cm_week0(1),
    'teams', (select coalesce(jsonb_agg(x order by (x->>'score')::bigint desc, x->>'name'), '[]') from (
      select jsonb_build_object('id', t.id, 'name', t.name, 'emoji', t.emoji, 'color', t.color, 'owner', t.owner,
        'members', (select coalesce(jsonb_agg(cm_user(m.user_id) || jsonb_build_object('rounds',
                       (select count(*) from casino_rounds r where r.user_id = m.user_id and casino_is_game(r.game) and r.bet >= 10 and r.created_at >= cm_week0())) order by m.joined_at), '[]')
                      from cm_team_members m where m.team_id = t.id),
        'score', (select count(*) from casino_rounds r join cm_team_members m on m.user_id = r.user_id
                   where m.team_id = t.id and casino_is_game(r.game) and r.bet >= 10 and r.created_at >= cm_week0()),
        'net', (select coalesce(sum(r.payout - r.bet), 0) from casino_rounds r join cm_team_members m on m.user_id = r.user_id
                   where m.team_id = t.id and casino_is_game(r.game) and r.created_at >= cm_week0())) as x
      from cm_teams t) s));
end $$;

create or replace function public.cm_team_create(p_name text, p_emoji text, p_color text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); n text := btrim(coalesce(p_name, '')); tid bigint; b bigint;
begin
  if length(n) < 3 or length(n) > 24 then raise exception 'A csapat neve 3–24 karakter legyen.'; end if;
  if exists (select 1 from cm_team_members where user_id = uid) then raise exception 'Már tagja vagy egy csapatnak. Előbb lépj ki belőle.'; end if;
  if exists (select 1 from cm_teams where lower(name) = lower(n)) then raise exception 'Ilyen nevű csapat már van.'; end if;
  b := cm_charge(cm_team_cost(), 'team', jsonb_build_object('name', n));
  insert into cm_teams (name, emoji, color, owner)
    values (n, coalesce(nullif(left(btrim(p_emoji), 4), ''), '⚑'),
            case when p_color ~ '^#[0-9a-fA-F]{6}$' then p_color else '#2f855a' end, uid)
    returning id into tid;
  insert into cm_team_members (user_id, team_id) values (uid, tid);
  perform cm_post('team', uid, jsonb_build_object('name', n, 'emoji', coalesce(nullif(left(btrim(p_emoji), 4), ''), '⚑')));
  return jsonb_build_object('id', tid, 'balance', b);
end $$;

create or replace function public.cm_team_join(p_team bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); t public.cm_teams;
begin
  select * into t from cm_teams where id = p_team for update;
  if t.id is null then raise exception 'Ez a csapat már nem létezik.'; end if;
  if exists (select 1 from cm_team_members where user_id = uid) then raise exception 'Már tagja vagy egy csapatnak. Előbb lépj ki belőle.'; end if;
  if (select count(*) from cm_team_members where team_id = p_team) >= cm_team_max() then raise exception 'Ez a csapat megtelt (max. % fő).', cm_team_max(); end if;
  insert into cm_team_members (user_id, team_id) values (uid, p_team);
  insert into cm_team_msgs (team_id, user_id, content) values (p_team, null, '👋 ' || pname(uid) || ' csatlakozott a csapathoz.');
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.cm_team_leave()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); tid bigint; nxt uuid;
begin
  delete from cm_team_members where user_id = uid returning team_id into tid;
  if tid is null then return jsonb_build_object('ok', true); end if;
  select user_id into nxt from cm_team_members where team_id = tid order by joined_at limit 1;
  if nxt is null then delete from cm_teams where id = tid;
  else
    update cm_teams set owner = nxt where id = tid and owner = uid;
    insert into cm_team_msgs (team_id, user_id, content) values (tid, null, '🚪 ' || pname(uid) || ' kilépett a csapatból.');
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.cm_team_msgs(p_after bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := cm_me(); tid bigint;
begin
  select team_id into tid from cm_team_members where user_id = uid;
  if tid is null then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(x order by (x->>'id')::bigint), '[]') from (
    select jsonb_build_object('id', m.id, 'content', m.content, 'created_at', m.created_at, 'user', cm_user(m.user_id)) as x
      from cm_team_msgs m where m.team_id = tid and m.id > coalesce(p_after, 0) order by m.id desc limit 60) s);
end $$;

create or replace function public.cm_team_send(p_text text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); tid bigint; t text := btrim(coalesce(p_text, ''));
begin
  select team_id into tid from cm_team_members where user_id = uid;
  if tid is null then raise exception 'Nem vagy csapattag.'; end if;
  if t = '' then return null; end if;
  if (select count(*) from cm_team_msgs where user_id = uid and created_at > now() - interval '1 minute') >= 15 then raise exception 'Lassíts egy kicsit. 🙂'; end if;
  insert into cm_team_msgs (team_id, user_id, content) values (tid, uid, left(t, 500));
  delete from cm_team_msgs where team_id = tid and id < (select id from cm_team_msgs where team_id = tid order by id desc offset 300 limit 1);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- vendégkönyv
create table if not exists public.cm_guestbook (
  id         bigint generated always as identity primary key,
  owner      uuid not null references public.profiles(id) on delete cascade,
  author     uuid not null references public.profiles(id) on delete cascade,
  content    text not null,
  created_at timestamptz not null default now()
);
create index if not exists cm_guestbook_owner_idx on public.cm_guestbook (owner, id desc);

create or replace function public.cm_gb_list(p_owner uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := cm_me(); adm boolean := coalesce((select r.rank >= 9 from profiles p join roles r on r.key = p.role where p.id = uid), false);
begin
  return (select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]') from (
    select jsonb_build_object('id', g.id, 'content', g.content, 'created_at', g.created_at, 'author', cm_user(g.author),
                              'can_delete', g.author = uid or g.owner = uid or adm) as x
      from cm_guestbook g where g.owner = p_owner order by g.id desc limit 60) s);
end $$;

create or replace function public.cm_gb_post(p_owner uuid, p_text text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); t text := btrim(coalesce(p_text, ''));
begin
  if length(t) < 1 then raise exception 'Írj valamit. 🙂'; end if;
  if length(t) > 300 then raise exception 'Legfeljebb 300 karakter fér bele.'; end if;
  if not exists (select 1 from profiles where id = p_owner) then raise exception 'Ez a felhasználó nem létezik.'; end if;
  if (select count(*) from cm_guestbook where author = uid and created_at > now() - interval '1 hour') >= 10 then raise exception 'Óránként legfeljebb 10 bejegyzést írhatsz.'; end if;
  insert into cm_guestbook (owner, author, content) values (p_owner, uid, t);
  if p_owner <> uid then
    perform notify(p_owner, 'guestbook', 'apex', '📖 ' || pname(uid) || ' írt a vendégkönyvedbe', left(t, 140), 'gb:' || p_owner, uid, null, '{}'::jsonb);
  end if;
  return cm_gb_list(p_owner);
end $$;

create or replace function public.cm_gb_delete(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); g public.cm_guestbook; adm boolean := coalesce((select r.rank >= 9 from profiles p join roles r on r.key = p.role where p.id = uid), false);
begin
  select * into g from cm_guestbook where id = p_id;
  if g.id is null then return null; end if;
  if not (g.author = uid or g.owner = uid or adm) then raise exception 'Ezt a bejegyzést nem törölheted.'; end if;
  delete from cm_guestbook where id = p_id;
  return cm_gb_list(g.owner);
end $$;

-- ---------------------------------------------------------------- progresszív jackpot
create table if not exists public.cm_jackpot (
  id          int primary key default 1 check (id = 1),
  amount      bigint not null default 50000,
  last_user   uuid references public.profiles(id) on delete set null,
  last_amount bigint,
  last_game   text,
  last_at     timestamptz,
  hits        int not null default 0
);
insert into public.cm_jackpot (id) values (1) on conflict (id) do nothing;

create or replace function public.cm_jackpot_seed() returns bigint language sql immutable as $$ select 50000::bigint; $$;

-- minden legalább 10 coin tétű játékkör: a tét 1%-a a kasszából a jackpotba, és esély a teljes jackpotra
-- (esély = tét / 20 000 000, legfeljebb 0,2%)
create or replace function public.cm_jackpot_on_round()
returns trigger language plpgsql security definer set search_path = public as $$
declare pot bigint;
begin
  update cm_jackpot set amount = amount + greatest(1, new.bet / 100) where id = 1 returning amount into pot;
  if casino_rand() < least(new.bet::numeric / 20000000, 0.002) then
    update cm_jackpot set amount = cm_jackpot_seed(), last_user = new.user_id, last_amount = pot, last_game = new.game, last_at = now(), hits = hits + 1 where id = 1;
    perform cm_credit(new.user_id, pot, 'jackpot', jsonb_build_object('game', new.game));
    perform cm_post('jackpot', new.user_id, jsonb_build_object('amount', pot, 'game', new.game));
    perform notify(new.user_id, 'coins', 'casino', '💰 JACKPOT! Tiéd a közös kassza!',
                   '+' || to_char(pot, 'FM999G999G999G999') || ' coin', 'casino', null, null, jsonb_build_object('amount', pot));
  end if;
  return null;
end $$;
drop trigger if exists casino_rounds_jackpot on public.casino_rounds;
create trigger casino_rounds_jackpot after insert on public.casino_rounds
  for each row when (public.casino_is_game(new.game) and new.bet >= 10) execute function public.cm_jackpot_on_round();

create or replace function public.cm_jackpot()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('amount', amount, 'hits', hits, 'last_amount', last_amount, 'last_game', last_game, 'last_at', last_at,
                            'last_user', cm_user(last_user), 'mine', last_user = auth.uid())
    from cm_jackpot where id = 1;
$$;

-- ---------------------------------------------------------------- heti aukció
create table if not exists public.cm_auctions (
  id        bigint generated always as identity primary key,
  item      text not null,
  week      date not null unique,
  ends_at   timestamptz not null,
  top_bid   bigint not null default 0,
  top_user  uuid references public.profiles(id) on delete set null,
  bids      int not null default 0,
  settled   boolean not null default false
);
create or replace function public.cm_auction_min() returns bigint language sql immutable as $$ select 20000::bigint; $$;

-- lejárt aukció lezárása + az e heti létrehozása (vasárnap 20:00-kor zár)
create or replace function public.cm_auction_tick()
returns public.cm_auctions language plpgsql security definer set search_path = public as $$
declare a public.cm_auctions; ids text[]; wk date := cm_week0()::date;
begin
  for a in select * from cm_auctions where not settled and ends_at <= now() for update loop
    if a.top_user is not null then
      insert into cm_rare_owned (user_id, item, how, price) values (a.top_user, a.item, 'auction', a.top_bid) on conflict do nothing;
      perform cm_post('auction', a.top_user, jsonb_build_object('item', a.item, 'price', a.top_bid));
      perform notify(a.top_user, 'coins', 'casino', '🔨 Megnyerted az aukciót!', 'A tárgy bekerült a gyűjteményedbe.', 'casino', null, null, '{}'::jsonb);
    end if;
    update cm_auctions set settled = true where id = a.id;
  end loop;
  select * into a from cm_auctions where week = wk;
  if a.id is null then
    select array_agg(x->>'id' order by ord) into ids from jsonb_array_elements(cm_rare_defs()) with ordinality t(x, ord) where x->>'p' is null;
    insert into cm_auctions (item, week, ends_at)
      values (ids[1 + (((wk - date '2026-01-05') / 7) % array_length(ids, 1) + array_length(ids, 1)) % array_length(ids, 1)], wk,
              cm_week0(1) - interval '4 hours')
      on conflict (week) do nothing;
    select * into a from cm_auctions where week = wk;
  end if;
  return a;
end $$;

create or replace function public.cm_auction()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); a public.cm_auctions;
begin
  a := cm_auction_tick();
  return jsonb_build_object('id', a.id, 'item', (select x from jsonb_array_elements(cm_rare_defs()) x where x->>'id' = a.item),
    'ends_at', a.ends_at, 'open', a.ends_at > now(), 'top_bid', a.top_bid, 'bids', a.bids, 'top_user', cm_user(a.top_user), 'mine', a.top_user = uid,
    'min_next', greatest(cm_auction_min(), a.top_bid + greatest(1000, ceil(a.top_bid * 0.05)::bigint)), 'now', now(),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('item', (select x from jsonb_array_elements(cm_rare_defs()) x where x->>'id' = h.item),
                  'price', h.top_bid, 'user', cm_user(h.top_user), 'week', h.week) order by h.week desc), '[]')
                  from (select * from cm_auctions where settled and top_user is not null order by week desc limit 6) h));
end $$;

create or replace function public.cm_auction_bid(p_amount bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); a public.cm_auctions; need bigint; b bigint;
begin
  a := cm_auction_tick();
  select * into a from cm_auctions where id = a.id for update;
  if a.ends_at <= now() then raise exception 'Ez az aukció már lezárult.'; end if;
  need := greatest(cm_auction_min(), a.top_bid + greatest(1000, ceil(a.top_bid * 0.05)::bigint));
  if p_amount is null or p_amount < need then raise exception 'A licit legalább % coin legyen.', to_char(need, 'FM999G999G999G999'); end if;
  if a.top_user = uid then
    b := cm_charge(p_amount - a.top_bid, 'auction', jsonb_build_object('item', a.item, 'raise', true));
  else
    b := cm_charge(p_amount, 'auction', jsonb_build_object('item', a.item));
    if a.top_user is not null then
      perform cm_credit(a.top_user, a.top_bid, 'auction_back', jsonb_build_object('item', a.item));
      perform notify(a.top_user, 'coins', 'casino', '🔨 Túllicitáltak az aukción', pname(uid) || ' többet ajánlott. A licitedet visszakaptad.', 'casino', uid, null, '{}'::jsonb);
    end if;
  end if;
  update cm_auctions set top_bid = p_amount, top_user = uid, bids = bids + 1,
         ends_at = greatest(ends_at, now() + interval '5 minutes')   -- az utolsó pillanatos licit meghosszabbít
   where id = a.id;
  return cm_auction() || jsonb_build_object('balance', b);
end $$;

-- ---------------------------------------------------------------- Hírességek fala
create table if not exists public.cm_fame (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  content    text not null,
  amount     bigint not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);
create or replace function public.cm_fame_min() returns bigint language sql immutable as $$ select 25000::bigint; $$;

create or replace function public.cm_fame()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('min', cm_fame_min(), 'items', coalesce((select jsonb_agg(x order by (x->>'amount')::bigint desc, x->>'created_at' desc) from (
    select jsonb_build_object('id', f.id, 'content', f.content, 'amount', f.amount, 'created_at', f.created_at, 'expires_at', f.expires_at, 'user', cm_user(f.user_id)) as x
      from cm_fame f where f.expires_at > now() order by f.amount desc, f.created_at desc limit 24) s), '[]'));
$$;

create or replace function public.cm_fame_post(p_text text, p_amount bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); t text := btrim(coalesce(p_text, '')); b bigint;
begin
  if length(t) < 2 or length(t) > 120 then raise exception 'Az üzenet 2–120 karakter legyen.'; end if;
  if p_amount is null or p_amount < cm_fame_min() then raise exception 'A Hírességek falára legalább % coinért kerülhetsz fel.', to_char(cm_fame_min(), 'FM999G999G999G999'); end if;
  if (select count(*) from cm_fame where user_id = uid and expires_at > now()) >= 3 then raise exception 'Egyszerre legfeljebb 3 üzeneted lehet a falon.'; end if;
  b := cm_charge(p_amount, 'fame', jsonb_build_object('text', left(t, 40)));
  insert into cm_fame (user_id, content, amount) values (uid, t, p_amount);
  perform cm_post('fame', uid, jsonb_build_object('amount', p_amount, 'text', t));
  return cm_fame() || jsonb_build_object('balance', b);
end $$;

-- ---------------------------------------------------------------- saját statisztika
create or replace function public.cm_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := cm_me(); since date := cm_today() - 29;
begin
  return (with r as (select game, bet, payout, payout - bet as d, created_at from casino_rounds where user_id = uid and casino_is_game(game))
  select jsonb_build_object(
    'rounds', (select count(*) from r),
    'wins', (select count(*) from r where d > 0),
    'wagered', (select coalesce(sum(bet), 0) from r),
    'net', (select coalesce(sum(d), 0) from r),
    'best', (select jsonb_build_object('profit', d, 'game', game, 'bet', bet, 'payout', payout, 'at', created_at) from r where d > 0 order by d desc limit 1),
    'worst', (select jsonb_build_object('loss', -d, 'game', game, 'at', created_at) from r where d < 0 order by d asc limit 1),
    'best_mult', (select coalesce(round(max(payout::numeric / nullif(bet, 0)), 2), 0) from r),
    'fav', (select game from r group by game order by count(*) desc limit 1),
    'games', (select coalesce(jsonb_agg(jsonb_build_object('game', game, 'rounds', n, 'wins', w, 'net', net, 'wagered', wag, 'best', best) order by n desc), '[]') from (
                select game, count(*) n, count(*) filter (where d > 0) w, sum(d) net, sum(bet) wag, greatest(max(d), 0) best from r group by game) g),
    'days', (select jsonb_agg(jsonb_build_object('day', dd::date, 'net', coalesce(s.net, 0), 'rounds', coalesce(s.n, 0)) order by dd) from
               generate_series(since, cm_today(), interval '1 day') dd
               left join (select (created_at at time zone 'Europe/Budapest')::date as day, sum(d) net, count(*) n from r
                           where created_at >= (since::timestamp at time zone 'Europe/Budapest') group by 1) s on s.day = dd::date),
    'hours', (select jsonb_agg(coalesce(h.n, 0) order by hh) from generate_series(0, 23) hh
               left join (select extract(hour from created_at at time zone 'Europe/Budapest')::int as hr, count(*) n from r group by 1) h on h.hr = hh),
    'streak', (select coalesce(max(len), 0) from (select count(*) len from (
                 select d > 0 as w, row_number() over (order by created_at) - row_number() over (partition by d > 0 order by created_at) as grp from r) x
                 where w group by grp) y),
    'jackpots', (select count(*) from casino_rounds where user_id = uid and game = 'jackpot'),
    'sinks', (select coalesce(sum(bet), 0) from casino_rounds where user_id = uid and game in ('rare','auction','fame','team'))));
end $$;

-- ---------------------------------------------------------------- profilkártya kiegészítés
create or replace function public.cm_card(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := cm_me(); p public.profiles;
begin
  select * into p from profiles where id = p_user;
  if p.id is null then return null; end if;
  return jsonb_build_object(
    'kudos', (select count(*) from cm_kudos where receiver = p_user),
    'kudos_week', (select count(*) from cm_kudos where receiver = p_user and created_at >= cm_week0()),
    'gave_today', exists (select 1 from cm_kudos where giver = uid and receiver = p_user and day = cm_today()),
    'my_left', 3 - (select count(*) from cm_kudos where giver = uid and day = cm_today()),
    'birthday', to_char(p.birthday, 'MM-DD'), 'bday_today', cm_is_bday(p.birthday),
    'team', (select jsonb_build_object('id', t.id, 'name', t.name, 'emoji', t.emoji, 'color', t.color)
               from cm_team_members m join cm_teams t on t.id = m.team_id where m.user_id = p_user),
    'rare', (select coalesce(jsonb_agg(item order by acquired_at), '[]') from cm_rare_owned where user_id = p_user),
    'ach', (select coalesce(jsonb_agg(qid order by created_at desc), '[]') from quest_claims where user_id = p_user and qid like 'a\_%'),
    'tourney_wins', (select count(*) from cm_tourney_claims where user_id = p_user and place = 1),
    'tourney_podium', (select count(*) from cm_tourney_claims where user_id = p_user),
    'jackpots', (select count(*) from casino_rounds where user_id = p_user and game = 'jackpot'),
    'gb', (select count(*) from cm_guestbook where owner = p_user));
end $$;

-- ---------------------------------------------------------------- hírfolyam lekérdezés
create or replace function public.cm_feed_list(p_limit int default 40)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by (x->>'at')::timestamptz desc), '[]') from (
    select x from (
      select jsonb_build_object('kind', f.kind, 'at', f.created_at, 'user', cm_user(f.user_id), 'data', f.data) as x, f.created_at as at
        from cm_feed f where f.created_at > now() - interval '14 days' and (f.user_id is null or not casino_hidden(f.user_id))
      union all
      select jsonb_build_object('kind', 'bigwin', 'at', r.created_at, 'user', cm_user(r.user_id),
                                'data', jsonb_build_object('game', r.game, 'profit', r.payout - r.bet, 'mult', round(r.payout::numeric / r.bet, 2))), r.created_at
        from casino_rounds r
       where r.created_at > now() - interval '7 days' and casino_is_game(r.game) and r.bet >= 10
         and (r.payout - r.bet >= 25000 or r.payout >= r.bet * 25) and not casino_hidden(r.user_id)
      union all
      select jsonb_build_object('kind', 'ach', 'at', q.created_at, 'user', cm_user(q.user_id), 'data', jsonb_build_object('qid', q.qid)), q.created_at
        from quest_claims q where q.created_at > now() - interval '7 days' and q.qid like 'a\_%' and not casino_hidden(q.user_id)
      union all
      select jsonb_build_object('kind', 'level', 'at', e.created_at, 'user', cm_user(e.user_id), 'data', jsonb_build_object('level', e.level)), e.created_at
        from level_events e where e.created_at > now() - interval '7 days' and e.level % 5 = 0 and not casino_hidden(e.user_id)
      union all
      select jsonb_build_object('kind', 'join', 'at', p.created_at, 'user', cm_user(p.id), 'data', '{}'::jsonb), p.created_at
        from profiles p where p.created_at > now() - interval '14 days'
    ) u order by at desc limit least(greatest(coalesce(p_limit, 40), 1), 100)) s;
$$;

-- =====================================================================
--  KÖZÖS BLACKJACK-ASZTAL
--  Két asztal (1: 10–50 000 coin, 2: VIP 1 000–1 000 000 coin), 5 hely.
--  Menet: tétrakás (12 mp az első tét után) → osztás → sorban mindenki
--  lép (20 mp, utána automatikusan megáll) → osztó 17-ig húz → kifizetés
--  → 7 mp eredmény → új kör. A pakli a böngészőhöz soha nem jut el.
--  Nincs háttérfolyamat: a menetet az asztalt néző játékosok lekérdezései
--  léptetik előre (bjt_state).
-- =====================================================================
create or replace function public.casino_is_game(p_game text)
returns boolean language sql immutable as $$
  select p_game in ('plinko','roulette','wheel','crash','avia','blackjack','mines','stocks','chicken','slot','heist','bjtable');
$$;

create table if not exists public.bjt_tables (
  id         int primary key,
  min_bet    bigint not null,
  max_bet    bigint not null,
  state      jsonb not null default '{"phase":"bet","seats":[null,null,null,null,null],"dealer":[],"deck":[],"round":0}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.bjt_tables enable row level security;
revoke all on public.bjt_tables from anon, authenticated;
insert into public.bjt_tables (id, min_bet, max_bet) values (1, 10, 50000), (2, 1000, 1000000) on conflict (id) do nothing;

-- kártya: 0..51; érték = c % 13 (0 = ász, 9..12 = 10, J, Q, K)
create or replace function public.bjt_total(p_cards jsonb)
returns int language plpgsql immutable as $$
declare t int := 0; aces int := 0; c jsonb; v int;
begin
  for c in select * from jsonb_array_elements(coalesce(p_cards, '[]'::jsonb)) loop
    v := (c::int) % 13;
    if v = 0 then aces := aces + 1; t := t + 11; elsif v >= 9 then t := t + 10; else t := t + v + 1; end if;
  end loop;
  while t > 21 and aces > 0 loop t := t - 10; aces := aces - 1; end loop;
  return t;
end $$;

create or replace function public.bjt_ms(t timestamptz default now())
returns bigint language sql stable as $$ select (extract(epoch from t) * 1000)::bigint; $$;

-- következő lépő hely (a p_from utáni első 'play' státuszú), vagy -1
create or replace function public.bjt_next(s jsonb, p_from int)
returns int language plpgsql immutable as $$
declare i int;
begin
  for i in (p_from + 1) .. 4 loop
    if s->'seats'->i <> 'null'::jsonb and s->'seats'->i->>'st' = 'play' then return i; end if;
  end loop;
  return -1;
end $$;

-- a menet léptetése (zárolt sorral hívd). Visszaadja az új állapotot.
create or replace function public.bjt_step(p_table int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.bjt_tables; s jsonb; nowms bigint := bjt_ms(); i int; seat jsonb; deck jsonb; dl jsonb; dt int; pt int;
        pay bigint; res text; any_bet boolean; guard int := 0; nb int;
begin
  select * into t from bjt_tables where id = p_table for update;
  if t.id is null then raise exception 'Nincs ilyen asztal.'; end if;
  s := t.state;
  loop
    guard := guard + 1; exit when guard > 12;
    if s->>'phase' = 'bet' then
      any_bet := exists (select 1 from jsonb_array_elements(s->'seats') x where x <> 'null'::jsonb);
      exit when not any_bet or (s->>'deadline')::bigint > nowms;
      -- osztás: 2 pakli megkeverve
      select jsonb_agg(c order by casino_rand()) into deck from (select g % 52 as c from generate_series(0, 103) g) k;
      for i in 0..4 loop
        if s->'seats'->i <> 'null'::jsonb then
          s := jsonb_set(s, array['seats', i::text, 'cards'], jsonb_build_array(deck->0, deck->1));
          deck := deck - 0 - 0;
          pt := bjt_total(s->'seats'->i->'cards');
          s := jsonb_set(s, array['seats', i::text, 'st'], to_jsonb(case when pt = 21 then 'bj' else 'play' end));
        end if;
      end loop;
      s := jsonb_set(s, '{dealer}', jsonb_build_array(deck->0, deck->1)); deck := deck - 0 - 0;
      s := jsonb_set(s, '{deck}', deck);
      s := s || jsonb_build_object('round', coalesce((s->>'round')::int, 0) + 1);
      if bjt_total(s->'dealer') = 21 then
        s := s || jsonb_build_object('phase', 'dealer', 'turn', -1);
      else
        nb := bjt_next(s, -1);
        if nb < 0 then s := s || jsonb_build_object('phase', 'dealer', 'turn', -1);
        else s := s || jsonb_build_object('phase', 'play', 'turn', nb, 'deadline', nowms + 20000); end if;
      end if;
    elsif s->>'phase' = 'play' then
      exit when (s->>'deadline')::bigint > nowms;
      i := (s->>'turn')::int;
      s := jsonb_set(s, array['seats', i::text, 'st'], '"stand"');
      nb := bjt_next(s, i);
      if nb < 0 then s := s || jsonb_build_object('phase', 'dealer', 'turn', -1);
      else s := s || jsonb_build_object('turn', nb, 'deadline', nowms + 20000); end if;
    elsif s->>'phase' = 'dealer' then
      dl := s->'dealer'; deck := s->'deck';
      -- az osztó csak akkor húz, ha van még élő (nem besokallt, nem blackjackes) játékos
      if exists (select 1 from jsonb_array_elements(s->'seats') x where x <> 'null'::jsonb and x->>'st' = 'stand') then
        while bjt_total(dl) < 17 loop dl := dl || jsonb_build_array(deck->0); deck := deck - 0; end loop;
      end if;
      s := jsonb_set(s, '{dealer}', dl); s := jsonb_set(s, '{deck}', deck);
      dt := bjt_total(dl);
      for i in 0..4 loop
        seat := s->'seats'->i;
        continue when seat = 'null'::jsonb;
        pt := bjt_total(seat->'cards');
        if seat->>'st' = 'bust' then pay := 0; res := 'bust';
        elsif seat->>'st' = 'bj' then
          if dt = 21 and jsonb_array_length(dl) = 2 then pay := (seat->>'bet')::bigint; res := 'push';
          else pay := floor((seat->>'bet')::bigint * 2.5); res := 'bj'; end if;
        elsif dt = 21 and jsonb_array_length(dl) = 2 then pay := 0; res := 'lose';
        elsif dt > 21 or pt > dt then pay := (seat->>'bet')::bigint * 2; res := 'win';
        elsif pt = dt then pay := (seat->>'bet')::bigint; res := 'push';
        else pay := 0; res := 'lose'; end if;
        s := jsonb_set(s, array['seats', i::text], seat || jsonb_build_object('pay', pay, 'res', res, 'st', 'done'));
        update casino_wallets set balance = balance + pay, won_total = won_total + greatest(pay - (seat->>'bet')::bigint, 0), updated_at = now()
         where user_id = (seat->>'uid')::uuid;
        insert into casino_rounds (user_id, game, bet, payout, detail)
          values ((seat->>'uid')::uuid, 'bjtable', (seat->>'bet')::bigint, pay,
                  jsonb_build_object('table', p_table, 'cards', seat->'cards', 'dealer', dl, 'res', res, 'round', s->'round'));
      end loop;
      s := s || jsonb_build_object('phase', 'done', 'turn', -1, 'deadline', nowms + 7000);
    elsif s->>'phase' = 'done' then
      exit when (s->>'deadline')::bigint > nowms;
      s := jsonb_build_object('phase', 'bet', 'seats', '[null,null,null,null,null]'::jsonb, 'dealer', '[]'::jsonb, 'deck', '[]'::jsonb,
                              'round', s->'round', 'last', (select jsonb_agg(case when x = 'null'::jsonb then null else jsonb_build_object('uid', x->'uid', 'bet', x->'bet') end) from jsonb_array_elements(s->'seats') x));
    else
      exit;
    end if;
  end loop;
  if s is distinct from t.state then update bjt_tables set state = s, updated_at = now() where id = p_table; end if;
  return s;
end $$;

-- a böngészőnek szóló nézet: pakli nélkül, az osztó második lapja rejtve, amíg a játékosok lépnek
create or replace function public.bjt_view(p_table int, s jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t public.bjt_tables; v jsonb; i int; seats jsonb := '[]'::jsonb; seat jsonb;
begin
  select * into t from bjt_tables where id = p_table;
  for i in 0..4 loop
    seat := s->'seats'->i;
    if seat is null or seat = 'null'::jsonb then seats := seats || 'null'::jsonb;
    else seats := seats || jsonb_build_array(seat || jsonb_build_object('user', cm_user((seat->>'uid')::uuid), 'total', bjt_total(seat->'cards'))); end if;
  end loop;
  v := (s - 'deck') || jsonb_build_object('seats', seats, 'table', p_table, 'min_bet', t.min_bet, 'max_bet', t.max_bet,
         'now', bjt_ms(), 'me', auth.uid(),
         'balance', (select balance from casino_wallets where user_id = auth.uid()));
  if s->>'phase' in ('bet', 'play') and jsonb_array_length(coalesce(s->'dealer', '[]'::jsonb)) >= 2 then
    v := jsonb_set(v, '{dealer}', jsonb_build_array(s->'dealer'->0, -1)) || jsonb_build_object('dealer_total', null);
  else
    v := v || jsonb_build_object('dealer_total', case when jsonb_array_length(coalesce(s->'dealer', '[]'::jsonb)) > 0 then bjt_total(s->'dealer') end);
  end if;
  return v;
end $$;

create or replace function public.bjt_state(p_table int)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform cm_me();
  return bjt_view(p_table, bjt_step(p_table));
end $$;

-- az összes asztal áttekintése (a lobbyhoz)
create or replace function public.bjt_list()
returns jsonb language plpgsql security definer set search_path = public as $$
declare r record; out jsonb := '[]'::jsonb; s jsonb;
begin
  perform cm_me();
  for r in select id, min_bet, max_bet from bjt_tables order by id loop
    s := bjt_step(r.id);
    out := out || jsonb_build_array(jsonb_build_object('id', r.id, 'min_bet', r.min_bet, 'max_bet', r.max_bet, 'phase', s->>'phase',
             'players', (select coalesce(jsonb_agg(cm_user((x->>'uid')::uuid)), '[]') from jsonb_array_elements(s->'seats') x where x <> 'null'::jsonb)));
  end loop;
  return out;
end $$;

create or replace function public.bjt_bet(p_table int, p_seat int, p_bet bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); s jsonb; t public.bjt_tables; ban timestamptz; reason text; cfg public.casino_game_config;
begin
  select casino_banned_until, casino_ban_reason into ban, reason from profiles where id = uid;
  if ban is not null and ban > now() then
    raise exception 'Ki vagy tiltva a kaszinóból eddig: %.%', to_char(ban at time zone 'Europe/Budapest', 'YYYY.MM.DD HH24:MI'), coalesce(' Indok: ' || reason, '');
  end if;
  select * into cfg from casino_game_config where game = 'bjtable';
  if cfg.game is not null and not cfg.enabled then raise exception 'Ez a játék most karbantartás miatt szünetel.'; end if;
  s := bjt_step(p_table);
  select * into t from bjt_tables where id = p_table;
  if s->>'phase' <> 'bet' then raise exception 'Most épp megy egy kör. Várd meg a következőt!'; end if;
  if p_seat < 0 or p_seat > 4 then raise exception 'Nincs ilyen hely.'; end if;
  if p_bet < t.min_bet or p_bet > t.max_bet then
    raise exception 'Ennél az asztalnál a tét % és % coin között lehet.', to_char(t.min_bet, 'FM999G999G999'), to_char(t.max_bet, 'FM999G999G999');
  end if;
  if exists (select 1 from jsonb_array_elements(s->'seats') x where x <> 'null'::jsonb and x->>'uid' = uid::text) then raise exception 'Már ülsz ennél az asztalnál.'; end if;
  if s->'seats'->p_seat <> 'null'::jsonb then raise exception 'Ez a hely foglalt.'; end if;
  perform casino_take(p_bet);
  s := jsonb_set(s, array['seats', p_seat::text], jsonb_build_object('uid', uid, 'bet', p_bet, 'cards', '[]'::jsonb, 'st', 'wait'));
  if s->>'deadline' is null or not exists (select 1 from jsonb_array_elements(t.state->'seats') x where x <> 'null'::jsonb) then
    s := s || jsonb_build_object('deadline', bjt_ms() + 12000);
  end if;
  update bjt_tables set state = s, updated_at = now() where id = p_table;
  return bjt_view(p_table, s);
end $$;

-- tét visszavonása, amíg nincs osztás
create or replace function public.bjt_cancel(p_table int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); s jsonb; i int; b bigint;
begin
  s := bjt_step(p_table);
  if s->>'phase' <> 'bet' then raise exception 'Az osztás után már nem lehet visszavonni.'; end if;
  for i in 0..4 loop
    if s->'seats'->i <> 'null'::jsonb and s->'seats'->i->>'uid' = uid::text then
      b := (s->'seats'->i->>'bet')::bigint;
      update casino_wallets set balance = balance + b, wagered = greatest(wagered - b, 0), updated_at = now() where user_id = uid;
      s := jsonb_set(s, array['seats', i::text], 'null'::jsonb);
    end if;
  end loop;
  update bjt_tables set state = s, updated_at = now() where id = p_table;
  return bjt_view(p_table, s);
end $$;

create or replace function public.bjt_act(p_table int, p_action text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := cm_me(); s jsonb; i int; seat jsonb; deck jsonb; pt int; nb int; b bigint;
begin
  s := bjt_step(p_table);
  if s->>'phase' <> 'play' then raise exception 'Most nem te jössz.'; end if;
  i := (s->>'turn')::int; seat := s->'seats'->i;
  if seat->>'uid' <> uid::text then raise exception 'Most nem te jössz.'; end if;
  deck := s->'deck';
  if p_action = 'hit' then
    seat := jsonb_set(seat, '{cards}', (seat->'cards') || jsonb_build_array(deck->0)); deck := deck - 0;
    pt := bjt_total(seat->'cards');
    if pt > 21 then seat := seat || '{"st":"bust"}'; elsif pt = 21 then seat := seat || '{"st":"stand"}'; end if;
  elsif p_action = 'stand' then
    seat := seat || '{"st":"stand"}';
  elsif p_action = 'double' then
    if jsonb_array_length(seat->'cards') <> 2 then raise exception 'Duplázni csak az első két lapnál lehet.'; end if;
    b := (seat->>'bet')::bigint;
    perform casino_take(b);
    seat := jsonb_set(seat, '{cards}', (seat->'cards') || jsonb_build_array(deck->0)); deck := deck - 0;
    seat := seat || jsonb_build_object('bet', b * 2, 'dbl', true, 'st', case when bjt_total(seat->'cards') > 21 then 'bust' else 'stand' end);
  else
    raise exception 'Ismeretlen lépés.';
  end if;
  s := jsonb_set(s, array['seats', i::text], seat);
  s := jsonb_set(s, '{deck}', deck);
  if seat->>'st' <> 'play' then
    nb := bjt_next(s, i);
    if nb < 0 then s := s || jsonb_build_object('phase', 'dealer', 'turn', -1);
    else s := s || jsonb_build_object('turn', nb, 'deadline', bjt_ms() + 20000); end if;
  else
    s := s || jsonb_build_object('deadline', bjt_ms() + 20000);
  end if;
  update bjt_tables set state = s, updated_at = now() where id = p_table;
  return bjt_view(p_table, bjt_step(p_table));
end $$;

-- ---------------------------------------------------------------- jogosultságok
revoke all on public.cm_feed, public.cm_rare_owned, public.cm_goal_weeks, public.cm_goal_claims, public.cm_tourney_claims,
  public.cm_polls, public.cm_poll_votes, public.cm_kudos, public.cm_bday_claims, public.cm_teams, public.cm_team_members,
  public.cm_team_msgs, public.cm_guestbook, public.cm_jackpot, public.cm_auctions, public.cm_fame from anon, authenticated;
alter table public.cm_feed enable row level security;
alter table public.cm_rare_owned enable row level security;
alter table public.cm_goal_weeks enable row level security;
alter table public.cm_goal_claims enable row level security;
alter table public.cm_tourney_claims enable row level security;
alter table public.cm_polls enable row level security;
alter table public.cm_poll_votes enable row level security;
alter table public.cm_kudos enable row level security;
alter table public.cm_bday_claims enable row level security;
alter table public.cm_teams enable row level security;
alter table public.cm_team_members enable row level security;
alter table public.cm_team_msgs enable row level security;
alter table public.cm_guestbook enable row level security;
alter table public.cm_jackpot enable row level security;
alter table public.cm_auctions enable row level security;
alter table public.cm_fame enable row level security;

-- belső függvények: kívülről nem hívhatók
revoke all on function public.cm_credit(uuid, bigint, text, jsonb), public.cm_charge(bigint, text, jsonb), public.cm_post(text, uuid, jsonb),
  public.cm_goal_target(), public.cm_tourney_board(int), public.cm_auction_tick(), public.cm_jackpot_on_round(), public.cm_xp_boost(uuid),
  public.cm_user(uuid), public.bjt_step(int), public.bjt_view(int, jsonb), public.level_on_round()
  from public, anon, authenticated;
-- a többi csak bejelentkezve
revoke all on function public.cm_rare_shop(), public.cm_rare_buy(text), public.cm_goal(), public.cm_goal_claim(), public.cm_tourney(),
  public.cm_tourney_claim(), public.cm_poll_create(text, text[]), public.cm_poll_get(bigint), public.cm_poll_vote(bigint, int),
  public.cm_kudos_give(uuid), public.cm_bday_set(int, int), public.cm_bday(), public.cm_bday_claim(), public.cm_team_list(),
  public.cm_team_create(text, text, text), public.cm_team_join(bigint), public.cm_team_leave(), public.cm_team_msgs(bigint),
  public.cm_team_send(text), public.cm_gb_list(uuid), public.cm_gb_post(uuid, text), public.cm_gb_delete(bigint), public.cm_jackpot(),
  public.cm_auction(), public.cm_auction_bid(bigint), public.cm_fame(), public.cm_fame_post(text, bigint), public.cm_stats(),
  public.cm_card(uuid), public.cm_feed_list(int), public.bjt_state(int), public.bjt_list(), public.bjt_bet(int, int, bigint),
  public.bjt_cancel(int), public.bjt_act(int, text)
  from public, anon;
grant execute on function public.cm_rare_shop(), public.cm_rare_buy(text), public.cm_goal(), public.cm_goal_claim(), public.cm_tourney(),
  public.cm_tourney_claim(), public.cm_poll_create(text, text[]), public.cm_poll_get(bigint), public.cm_poll_vote(bigint, int),
  public.cm_kudos_give(uuid), public.cm_bday_set(int, int), public.cm_bday(), public.cm_bday_claim(), public.cm_team_list(),
  public.cm_team_create(text, text, text), public.cm_team_join(bigint), public.cm_team_leave(), public.cm_team_msgs(bigint),
  public.cm_team_send(text), public.cm_gb_list(uuid), public.cm_gb_post(uuid, text), public.cm_gb_delete(bigint), public.cm_jackpot(),
  public.cm_auction(), public.cm_auction_bid(bigint), public.cm_fame(), public.cm_fame_post(text, bigint), public.cm_stats(),
  public.cm_card(uuid), public.cm_feed_list(int), public.bjt_state(int), public.bjt_list(), public.bjt_bet(int, int, bigint),
  public.bjt_cancel(int), public.bjt_act(int, text)
  to authenticated;
