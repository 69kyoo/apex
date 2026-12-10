-- =====================================================================
--  018 — Öt új játék: Aknamező, Seszták Tőzsde, Csirke a sztrádán,
--  Arany Hetes (nyerőgép) és Kasszafúró (betörős nyerőgép)
--  Minden sorsolás itt, az adatbázisban történik, a böngésző csak animál.
--  A szintek, küldetések, napi toplista és a „legutóbb nyert” is
--  számolja az új játékokat.
--
--  Előfeltétel: 005, 010, 012, 013, 014, 016, 017
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

-- ---------- Melyik kör számít valódi játéknak ----------
create or replace function public.casino_is_game(p_game text)
returns boolean language sql immutable as $$
  select p_game in ('plinko','roulette','wheel','crash','avia','blackjack','mines','stocks','chicken','slot','heist');
$$;

-- szint-XP minden játék nyereménye után
drop trigger if exists casino_rounds_level on public.casino_rounds;
create trigger casino_rounds_level after insert on public.casino_rounds
  for each row when (public.casino_is_game(new.game) and new.payout > new.bet)
  execute function public.level_on_round();

-- legutóbbi nyerések
create or replace function public.casino_last_wins(p_limit int default 8)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(t order by t.created_at desc), '[]'::jsonb) from (
    select p.username, p.display_name, p.color, r.game, r.bet, r.payout,
           r.payout - r.bet as profit, r.created_at
      from casino_rounds r join profiles p on p.id = r.user_id
     where casino_is_game(r.game) and r.payout > r.bet
     order by r.created_at desc
     limit least(greatest(coalesce(p_limit, 8), 1), 20)) t;
$$;

-- küldetés-statisztika (a 016-os kezdőidőponttal)
create or replace function public.quest_stats(p_uid uuid, p_since timestamptz)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'rounds',   count(*) filter (where g),
    'wins',     count(*) filter (where g and payout > bet),
    'wagered',  coalesce(sum(bet) filter (where g), 0),
    'profit',   coalesce(sum(payout - bet) filter (where g and payout > bet), 0),
    'mult',     coalesce(round(max(payout::numeric / nullif(bet, 0)) filter (where g), 2), 0),
    'best',     greatest(coalesce(max(payout - bet) filter (where g), 0), 0),
    'games',    count(distinct game) filter (where g),
    'plinko',   count(*) filter (where g and game = 'plinko'),
    'roulette', count(*) filter (where g and game = 'roulette'),
    'wheel',    count(*) filter (where g and game = 'wheel'),
    'crash_w',  count(*) filter (where g and game = 'crash' and payout > bet),
    'bj_w',     count(*) filter (where g and game = 'blackjack' and payout > bet),
    'avia_w',   count(*) filter (where g and game = 'avia' and payout > bet),
    'daily',    count(*) filter (where game = 'daily'),
    'fs',       count(*) filter (where game = 'freespin'),
    'pay',      count(*) filter (where game = 'pay_out'))
  from (select game, bet, payout, (casino_is_game(game) and bet >= 10) as g
          from casino_rounds where user_id = p_uid and created_at >= greatest(p_since, quest_epoch())) r;
$$;
revoke all on function public.quest_stats(uuid, timestamptz) from public, anon, authenticated;

-- napi toplista
create or replace function public.casino_daily_top()
returns jsonb language sql stable security definer set search_path = public as $$
  with r as (
    select user_id, game, bet, payout, payout - bet as d
      from casino_rounds
     where casino_is_game(game) and bet > 0
       and created_at >= ((now() at time zone 'Europe/Budapest')::date::timestamp at time zone 'Europe/Budapest')
  ), s as (
    select user_id,
           count(*) as rounds,
           count(*) filter (where d > 0) as wins,
           greatest(coalesce(max(d), 0), 0) as best_win,
           greatest(coalesce(-min(d), 0), 0) as worst_loss,
           coalesce(sum(d), 0) as net,
           coalesce(sum(bet), 0) as wagered,
           coalesce(round(max(payout::numeric / bet), 2), 0) as best_mult,
           (array_agg(game order by d desc))[1] as best_game,
           (array_agg(game order by d asc))[1] as worst_game
      from r group by user_id
  ), j as (
    select s.user_id, jsonb_build_object(
             'username', p.username, 'display_name', p.display_name, 'color', p.color,
             'rounds', s.rounds, 'wins', s.wins, 'best_win', s.best_win, 'worst_loss', s.worst_loss,
             'net', s.net, 'wagered', s.wagered, 'best_mult', s.best_mult,
             'best_game', case when s.best_win > 0 then s.best_game end,
             'worst_game', case when s.worst_loss > 0 then s.worst_game end,
             'is_me', s.user_id = auth.uid()) as v, s.best_win, s.worst_loss, s.net
      from s join profiles p on p.id = s.user_id
  )
  select jsonb_build_object(
    'me',     (select v from j where user_id = auth.uid()),
    'top',    (select v from j where best_win > 0 order by best_win desc, net desc limit 1),
    'runner', (select v from j where best_win > 0 order by best_win desc, net desc offset 1 limit 1),
    'loser',  (select v from j where worst_loss > 0 order by worst_loss desc, net asc limit 1),
    'players', (select count(*) from j),
    'day',    (now() at time zone 'Europe/Budapest')::date);
$$;

-- =====================================================================
--  AKNAMEZŐ (5×5, 1–24 akna; szorzó = 0.97 / a túlélés esélye)
-- =====================================================================
create or replace function public.casino_mines_mult(p_mines int, p_k int)
returns numeric language plpgsql immutable as $$
declare m numeric := 0.97; i int;
begin
  for i in 0 .. p_k - 1 loop m := m * (25 - i)::numeric / (25 - p_mines - i); end loop;
  return floor(m * 100) / 100;
end $$;

create or replace function public.casino_mines_view(r public.casino_live, p_balance bigint)
returns jsonb language plpgsql stable as $$
declare st jsonb := r.state; n int := (st->>'n')::int; k int := jsonb_array_length(st->'picks');
begin
  return jsonb_build_object('id', r.id, 'bet', r.bet, 'mines', n, 'picks', st->'picks',
    'mult', case when k = 0 then 0 else casino_mines_mult(n, k) end,
    'next', case when k >= 25 - n then null else casino_mines_mult(n, k + 1) end,
    'done', r.done, 'result', st->'result', 'payout', coalesce((st->>'payout')::bigint, 0),
    'hit', st->'hit', 'field', case when r.done then st->'mines' else null end, 'balance', p_balance);
end $$;

create or replace function public.casino_mines_end(p_id uuid, p_cash boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.casino_live; n int; k int; pay bigint := 0; bal bigint;
begin
  select * into r from casino_live where id = p_id for update;
  n := (r.state->>'n')::int; k := jsonb_array_length(r.state->'picks');
  if p_cash then pay := floor(r.bet * casino_mines_mult(n, k)); end if;
  bal := casino_settle('mines', r.bet, pay, jsonb_build_object('mines', n, 'picks', k));
  update casino_live set done = true, state = state || jsonb_build_object('result', case when p_cash then 'cashed' else 'boom' end, 'payout', pay)
    where id = p_id returning * into r;
  return casino_mines_view(r, bal);
end $$;

create or replace function public.casino_mines_start(p_bet bigint, p_mines int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare old record; bal bigint; mines jsonb; r public.casino_live;
begin
  if p_mines is null or p_mines not between 1 and 24 then raise exception 'Az aknák száma 1 és 24 között lehet.'; end if;
  -- félbehagyott kör: ha már volt felfedett mező, kifizetjük, különben a tét visszajár
  for old in select id, bet, state from casino_live where user_id = auth.uid() and game = 'mines' and not done loop
    if jsonb_array_length(old.state->'picks') > 0 then perform casino_mines_end(old.id, true);
    else
      perform casino_settle('mines', old.bet, old.bet, jsonb_build_object('refund', true));
      update casino_live set done = true, state = state || '{"result":"refund"}' where id = old.id;
    end if;
  end loop;
  bal := casino_take(p_bet);
  select jsonb_agg(i) into mines from (select i from generate_series(0, 24) i order by casino_rand() limit p_mines) t;
  insert into casino_live (user_id, game, bet, state)
    values (auth.uid(), 'mines', p_bet, jsonb_build_object('n', p_mines, 'mines', mines, 'picks', '[]'::jsonb))
    returning * into r;
  return casino_mines_view(r, bal);
end $$;

create or replace function public.casino_mines_pick(p_id uuid, p_cell int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.casino_live; n int; bal bigint;
begin
  select * into r from casino_live where id = p_id and user_id = auth.uid() and game = 'mines' for update;
  if not found or r.done then raise exception 'Ez a kör már véget ért.'; end if;
  if p_cell is null or p_cell not between 0 and 24 then raise exception 'Érvénytelen mező.'; end if;
  if r.state->'picks' @> to_jsonb(p_cell) then raise exception 'Ezt a mezőt már felfedted.'; end if;
  n := (r.state->>'n')::int;
  if r.state->'mines' @> to_jsonb(p_cell) then
    update casino_live set state = state || jsonb_build_object('hit', p_cell) where id = p_id;
    return casino_mines_end(p_id, false);
  end if;
  update casino_live set state = jsonb_set(state, '{picks}', (state->'picks') || to_jsonb(p_cell)) where id = p_id returning * into r;
  if jsonb_array_length(r.state->'picks') >= 25 - n then return casino_mines_end(p_id, true); end if;
  select balance into bal from casino_wallets where user_id = auth.uid();
  return casino_mines_view(r, bal);
end $$;

create or replace function public.casino_mines_cashout(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.casino_live;
begin
  select * into r from casino_live where id = p_id and user_id = auth.uid() and game = 'mines' for update;
  if not found or r.done then raise exception 'Ez a kör már véget ért.'; end if;
  if jsonb_array_length(r.state->'picks') = 0 then raise exception 'Előbb fedj fel legalább egy mezőt.'; end if;
  return casino_mines_end(p_id, true);
end $$;

create or replace function public.casino_mines_current()
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.casino_live; bal bigint;
begin
  select * into r from casino_live where user_id = auth.uid() and game = 'mines' and not done order by created_at desc limit 1;
  if not found then return null; end if;
  select balance into bal from casino_wallets where user_id = auth.uid();
  return casino_mines_view(r, bal);
end $$;

-- =====================================================================
--  CSIRKE A SZTRÁDÁN (sávonként léphetsz tovább; szorzó = 0.97 / túlélés^k)
-- =====================================================================
create or replace function public.casino_chicken_cfg()
returns jsonb language sql immutable as $$
  select '{"easy":{"s":0.96,"lanes":24},"medium":{"s":0.88,"lanes":20},"hard":{"s":0.78,"lanes":16},"daredevil":{"s":0.6,"lanes":10}}'::jsonb;
$$;

create or replace function public.casino_chicken_mult(p_s numeric, p_k int)
returns numeric language sql immutable as $$
  select case when p_k <= 0 then 0 else floor(0.97 / power(p_s, p_k) * 100) / 100 end;
$$;

create or replace function public.casino_chicken_view(r public.casino_live, p_balance bigint)
returns jsonb language plpgsql stable as $$
declare st jsonb := r.state; c jsonb := casino_chicken_cfg()->(st->>'diff'); s numeric := (c->>'s')::numeric; k int := (st->>'step')::int;
begin
  return jsonb_build_object('id', r.id, 'bet', r.bet, 'diff', st->>'diff', 'step', k, 'lanes', (c->>'lanes')::int,
    'mults', (select jsonb_agg(casino_chicken_mult(s, i) order by i) from generate_series(1, (c->>'lanes')::int) i),
    'mult', casino_chicken_mult(s, k), 'done', r.done, 'result', st->'result',
    'payout', coalesce((st->>'payout')::bigint, 0), 'balance', p_balance);
end $$;

create or replace function public.casino_chicken_end(p_id uuid, p_cash boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.casino_live; s numeric; k int; pay bigint := 0; bal bigint;
begin
  select * into r from casino_live where id = p_id for update;
  s := (casino_chicken_cfg()->(r.state->>'diff')->>'s')::numeric; k := (r.state->>'step')::int;
  if p_cash then pay := floor(r.bet * casino_chicken_mult(s, k)); end if;
  bal := casino_settle('chicken', r.bet, pay, jsonb_build_object('diff', r.state->>'diff', 'step', k));
  update casino_live set done = true, state = state || jsonb_build_object('result', case when p_cash then 'cashed' else 'hit' end, 'payout', pay)
    where id = p_id returning * into r;
  return casino_chicken_view(r, bal);
end $$;

create or replace function public.casino_chicken_start(p_bet bigint, p_diff text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare old record; bal bigint; r public.casino_live;
begin
  if casino_chicken_cfg()->p_diff is null then raise exception 'Ismeretlen nehézség.'; end if;
  for old in select id, bet, state from casino_live where user_id = auth.uid() and game = 'chicken' and not done loop
    if (old.state->>'step')::int > 0 then perform casino_chicken_end(old.id, true);
    else
      perform casino_settle('chicken', old.bet, old.bet, jsonb_build_object('refund', true));
      update casino_live set done = true, state = state || '{"result":"refund"}' where id = old.id;
    end if;
  end loop;
  bal := casino_take(p_bet);
  insert into casino_live (user_id, game, bet, state)
    values (auth.uid(), 'chicken', p_bet, jsonb_build_object('diff', p_diff, 'step', 0)) returning * into r;
  return casino_chicken_view(r, bal);
end $$;

create or replace function public.casino_chicken_step(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.casino_live; c jsonb; bal bigint; k int;
begin
  select * into r from casino_live where id = p_id and user_id = auth.uid() and game = 'chicken' for update;
  if not found or r.done then raise exception 'Ez a kör már véget ért.'; end if;
  c := casino_chicken_cfg()->(r.state->>'diff');
  k := (r.state->>'step')::int + 1;
  if casino_rand() >= (c->>'s')::numeric then
    update casino_live set state = state || jsonb_build_object('step', k - 1, 'hit_lane', k) where id = p_id;
    return casino_chicken_end(p_id, false) || jsonb_build_object('hit_lane', k);
  end if;
  update casino_live set state = state || jsonb_build_object('step', k) where id = p_id returning * into r;
  if k >= (c->>'lanes')::int then return casino_chicken_end(p_id, true); end if;
  select balance into bal from casino_wallets where user_id = auth.uid();
  return casino_chicken_view(r, bal);
end $$;

create or replace function public.casino_chicken_cashout(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.casino_live;
begin
  select * into r from casino_live where id = p_id and user_id = auth.uid() and game = 'chicken' for update;
  if not found or r.done then raise exception 'Ez a kör már véget ért.'; end if;
  if (r.state->>'step')::int = 0 then raise exception 'Előbb lépj legalább egy sávot.'; end if;
  return casino_chicken_end(p_id, true);
end $$;

create or replace function public.casino_chicken_current()
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.casino_live; bal bigint;
begin
  select * into r from casino_live where user_id = auth.uid() and game = 'chicken' and not done order by created_at desc limit 1;
  if not found then return null; end if;
  select balance into bal from casino_wallets where user_id = auth.uid();
  return casino_chicken_view(r, bal);
end $$;

-- =====================================================================
--  SESZTÁK TŐZSDE (részvényárfolyam véletlen bolyongással; 3 volatilitás)
--  Másodpercenként 5 ártick, legfeljebb 60 másodperc. Vételkor 3% jutalék.
--  A teljes árfolyamot induláskor sorsolja a szerver, de csak a már
--  „megtörtént” pontokat adja ki. Eladáskor a szerver órája szerinti ár számít.
-- =====================================================================
create or replace function public.casino_stocks_tick(r public.casino_live)
returns int language sql stable as $$
  select least(300, floor(extract(epoch from (clock_timestamp() - (r.state->>'started')::timestamptz)) * 5)::int);
$$;

create or replace function public.casino_stocks_end(p_id uuid, p_idx int, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.casino_live; price numeric; pay bigint; bal bigint;
begin
  select * into r from casino_live where id = p_id for update;
  price := (r.state->'path'->>p_idx)::numeric;
  pay := floor(r.bet * 0.97 * price);
  bal := casino_settle('stocks', r.bet, pay, jsonb_build_object('vol', (r.state->>'vol')::int, 'price', price, 'tick', p_idx));
  update casino_live set done = true, state = state || jsonb_build_object('result', p_reason, 'payout', pay, 'idx', p_idx, 'price', price) where id = p_id;
  return jsonb_build_object('state', p_reason, 'idx', p_idx, 'price', price, 'payout', pay, 'balance', bal);
end $$;

create or replace function public.casino_stocks_resolve(p_id uuid, p_from int, p_sell boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.casino_live; idx int; bust int; res jsonb; pts jsonb; f int;
begin
  select * into r from casino_live where id = p_id and user_id = auth.uid() and game = 'stocks' for update;
  if not found then raise exception 'Nincs ilyen kör.'; end if;
  f := greatest(0, coalesce(p_from, 0));
  if r.done then
    idx := (r.state->>'idx')::int;
    res := jsonb_build_object('state', r.state->>'result', 'idx', idx, 'price', (r.state->>'price')::numeric,
      'payout', (r.state->>'payout')::bigint, 'balance', (select balance from casino_wallets where user_id = auth.uid()));
  else
    idx := casino_stocks_tick(r);
    select min(i) into bust from generate_series(0, idx) i where (r.state->'path'->>i)::numeric = 0;
    if bust is not null then res := casino_stocks_end(p_id, bust, 'bust'); idx := bust;
    elsif idx >= 300 then res := casino_stocks_end(p_id, 300, 'closed');
    elsif p_sell then res := casino_stocks_end(p_id, idx, 'sold');
    else res := jsonb_build_object('state', 'running', 'idx', idx); end if;
  end if;
  select coalesce(jsonb_agg(r.state->'path'->i order by i), '[]'::jsonb) into pts from generate_series(least(f, idx + 1), idx) i;
  return res || jsonb_build_object('from', least(f, idx + 1), 'points', pts);
end $$;

create or replace function public.casino_stocks_start(p_bet bigint, p_vol int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare old record; bal bigint; sig numeric; p numeric := 1; path numeric[] := array[1]; i int; z numeric; u numeric; rid uuid;
begin
  if p_vol is null or p_vol not between 1 and 3 then raise exception 'Érvénytelen volatilitás.'; end if;
  for old in select id from casino_live where user_id = auth.uid() and game = 'stocks' and not done loop
    perform casino_stocks_resolve(old.id, 0, true);
  end loop;
  bal := casino_take(p_bet);
  sig := case p_vol when 1 then 0.012 when 2 then 0.028 else 0.05 end;
  for i in 1 .. 300 loop
    if p > 0 then
      z := sqrt(-2 * ln(1 - casino_rand())) * cos(2 * pi() * casino_rand());
      p := p * exp(sig * z - sig * sig / 2);
      -- hírek: csak nagy volatilitásnál, átlagban nem változtatják az árat
      if p_vol = 3 then
        u := casino_rand();
        if u < 0.006 then p := p * 1.6; elsif u < 0.012 then p := p * 0.4; end if;
      end if;
      p := least(p, 250);
      if p < 0.02 then p := 0; end if;
    end if;
    path := path || round(p, 4);
  end loop;
  insert into casino_live (user_id, game, bet, state)
    values (auth.uid(), 'stocks', p_bet, jsonb_build_object('vol', p_vol, 'path', to_jsonb(path), 'started', clock_timestamp()))
    returning id into rid;
  return jsonb_build_object('id', rid, 'balance', bal, 'idx', 0, 'points', jsonb_build_array(1));
end $$;

create or replace function public.casino_stocks_poll(p_id uuid, p_from int)
returns jsonb language plpgsql security definer set search_path = public as $$
begin return casino_stocks_resolve(p_id, p_from, false); end $$;

create or replace function public.casino_stocks_sell(p_id uuid, p_from int)
returns jsonb language plpgsql security definer set search_path = public as $$
begin return casino_stocks_resolve(p_id, p_from, true); end $$;

-- folyamatban lévő kör visszatöltése (pl. oldalfrissítés után)
create or replace function public.casino_stocks_current()
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.casino_live;
begin
  select * into r from casino_live where user_id = auth.uid() and game = 'stocks' and not done order by created_at desc limit 1;
  if not found then return null; end if;
  return casino_stocks_resolve(r.id, 0, false) || jsonb_build_object('id', r.id, 'bet', r.bet, 'vol', (r.state->>'vol')::int);
end $$;

-- =====================================================================
--  ARANY HETES (5×3 nyerőgép, 10 nyerővonal, gyémánt joker)
-- =====================================================================
create or replace function public.casino_slot(p_bet bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  syms text[] := '{C,L,O,G,B,S,7,W}'; ws numeric[] := '{30,27,24,20,14,10,6,4}';
  pay jsonb := '{"C":[0.8,2,6.5],"L":[0.95,2.5,8.5],"O":[1.4,4,12],"G":[1.8,4.5,18],"B":[2.5,9,25],"S":[4,13,45],"7":[9,25,110],"W":[13,50,440]}';
  lines int[] := '{{1,1,1,1,1},{0,0,0,0,0},{2,2,2,2,2},{0,1,2,1,0},{2,1,0,1,2},{0,0,1,2,2},{2,2,1,0,0},{1,0,0,0,1},{1,2,2,2,1},{0,1,1,1,0}}';
  g text[] := '{}'; i int; j int; k int; rr numeric; cells text[]; wn int; n int; base text; wp numeric; sp numeric;
  total numeric := 0; wins jsonb := '[]'; grid jsonb := '[]'; payout bigint; bal bigint;
begin
  perform casino_take(p_bet);
  for i in 1 .. 15 loop
    rr := casino_rand() * 135; k := 8;
    for j in 1 .. 8 loop rr := rr - ws[j]; if rr < 0 then k := j; exit; end if; end loop;
    g := g || syms[k];
  end loop;
  for i in 1 .. 10 loop
    cells := array[]::text[];
    for j in 1 .. 5 loop cells := cells || g[(j - 1) * 3 + lines[i][j] + 1]; end loop;
    wn := 0; while wn < 5 and cells[wn + 1] = 'W' loop wn := wn + 1; end loop;
    wp := case when wn >= 3 then (pay->'W'->>(wn - 3))::numeric else 0 end;
    base := (select c from unnest(cells) c where c <> 'W' limit 1);
    n := 0;
    if base is not null then while n < 5 and cells[n + 1] in (base, 'W') loop n := n + 1; end loop; end if;
    sp := case when base is not null and n >= 3 then (pay->base->>(n - 3))::numeric else 0 end;
    if greatest(wp, sp) > 0 then
      wins := wins || jsonb_build_object('line', i - 1, 'sym', case when wp >= sp then 'W' else base end,
                                         'n', case when wp >= sp then wn else n end, 'mult', greatest(wp, sp));
      total := total + greatest(wp, sp);
    end if;
  end loop;
  for i in 0 .. 4 loop grid := grid || jsonb_build_array(to_jsonb(g[i * 3 + 1 : i * 3 + 3])); end loop;
  payout := floor(p_bet * total);
  bal := casino_settle('slot', p_bet, payout, jsonb_build_object('mult', round(total, 2)));
  return jsonb_build_object('grid', grid, 'wins', wins, 'mult', round(total, 2), 'payout', payout, 'balance', bal);
end $$;

-- =====================================================================
--  KASSZAFÚRÓ (5×4, 1024 nyerőút; 3+ dinamit = ingyen pörgetések,
--  ahol a betörő begyűjti a pénzeszsákok értékét)
-- =====================================================================
create or replace function public.casino_heist_grid(p_bonus boolean)
returns text[] language plpgsql volatile as $$
declare
  syms text[] := '{K,F,M,R,D,A,X,T}';
  wb numeric[] := '{26,24,22,15,10,7,3,3.2}'; wf numeric[] := '{26,24,22,15,10,7,4.2,0}';
  bv text[] := '{0.5,1,2,3,5,10,25,50}'; bw numeric[] := '{30,25,18,12,8,4,2,1}';
  g text[] := '{}'; reel int; row int; j int; k int; ws numeric[]; t numeric; rr numeric;
begin
  for reel in 0 .. 4 loop
    for row in 0 .. 3 loop
      if p_bonus and casino_rand() < 0.065 then
        rr := casino_rand() * 100; k := 1;
        for j in 1 .. 8 loop rr := rr - bw[j]; if rr < 0 then k := j; exit; end if; end loop;
        g := g || ('P' || bv[k]);
        continue;
      end if;
      ws := case when p_bonus then wf else wb end;
      if reel = 0 then ws[7] := 0; end if;
      t := 0; for j in 1 .. 8 loop t := t + ws[j]; end loop;
      rr := casino_rand() * t; k := 1;
      for j in 1 .. 8 loop rr := rr - ws[j]; if rr < 0 then k := j; exit; end if; end loop;
      g := g || syms[k];
    end loop;
  end loop;
  return g;
end $$;

create or replace function public.casino_heist_ways(g text[])
returns jsonb language plpgsql immutable as $$
declare
  pay jsonb := '{"K":[0.03,0.05,0.12],"F":[0.03,0.06,0.15],"M":[0.03,0.08,0.2],"R":[0.05,0.12,0.3],"D":[0.08,0.2,0.6],"A":[0.12,0.3,1.25]}';
  s text; reel int; c int; ways int; n int; m numeric; total numeric := 0; wins jsonb := '[]';
begin
  foreach s in array '{K,F,M,R,D,A}'::text[] loop
    ways := 1; n := 0;
    for reel in 0 .. 4 loop
      select count(*) into c from unnest(g[reel * 4 + 1 : reel * 4 + 4]) x where x in (s, 'X');
      exit when c = 0;
      ways := ways * c; n := n + 1;
    end loop;
    if n >= 3 then
      m := (pay->s->>(n - 3))::numeric * ways;
      wins := wins || jsonb_build_object('sym', s, 'n', n, 'ways', ways, 'mult', m);
      total := total + m;
    end if;
  end loop;
  return jsonb_build_object('wins', wins, 'mult', total);
end $$;

create or replace function public.casino_heist_json(g text[])
returns jsonb language sql immutable as $$
  select jsonb_agg(to_jsonb(g[i * 4 + 1 : i * 4 + 4]) order by i) from generate_series(0, 4) i;
$$;

create or replace function public.casino_heist(p_bet bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g text[]; w jsonb; sc int; fsn int; i int; total numeric; spins jsonb := '[]';
  bags numeric; robbers int; grab numeric; payout bigint; bal bigint; base jsonb; bm numeric; bw jsonb;
begin
  perform casino_take(p_bet);
  g := casino_heist_grid(false); w := casino_heist_ways(g);
  base := casino_heist_json(g); bm := (w->>'mult')::numeric; total := bm; bw := w->'wins';
  select count(*) into sc from unnest(g) x where x = 'T';
  fsn := case when sc >= 5 then 12 when sc = 4 then 10 when sc = 3 then 8 else 0 end;
  for i in 1 .. fsn loop
    g := casino_heist_grid(true);
    select coalesce(sum(substr(x, 2)::numeric), 0) into bags from unnest(g) x where x like 'P%';
    select count(*) into robbers from unnest(g) x where x = 'X';
    grab := case when robbers > 0 then bags * robbers else 0 end;
    w := casino_heist_ways(g);
    spins := spins || jsonb_build_object('grid', casino_heist_json(g), 'wins', w->'wins',
      'mult', round((w->>'mult')::numeric + grab, 2), 'bags', bags, 'robbers', robbers, 'grab', grab);
    total := total + (w->>'mult')::numeric + grab;
  end loop;
  total := least(5000, round(total, 2));
  payout := floor(p_bet * total);
  bal := casino_settle('heist', p_bet, payout, jsonb_build_object('mult', total, 'fs', fsn));
  return jsonb_build_object('grid', base, 'wins', bw, 'base', round(bm, 2), 'scatters', sc,
    'spins', spins, 'mult', total, 'payout', payout, 'balance', bal);
end $$;

-- ---------- Jogosultságok ----------
revoke all on function
  public.casino_mines_mult(int, int), public.casino_mines_view(public.casino_live, bigint), public.casino_mines_end(uuid, boolean),
  public.casino_chicken_mult(numeric, int), public.casino_chicken_view(public.casino_live, bigint), public.casino_chicken_end(uuid, boolean),
  public.casino_stocks_tick(public.casino_live), public.casino_stocks_end(uuid, int, text), public.casino_stocks_resolve(uuid, int, boolean),
  public.casino_heist_grid(boolean), public.casino_heist_ways(text[]), public.casino_heist_json(text[])
from public, anon, authenticated;
revoke all on function
  public.casino_mines_start(bigint, int), public.casino_mines_pick(uuid, int), public.casino_mines_cashout(uuid), public.casino_mines_current(),
  public.casino_chicken_start(bigint, text), public.casino_chicken_step(uuid), public.casino_chicken_cashout(uuid), public.casino_chicken_current(),
  public.casino_stocks_start(bigint, int), public.casino_stocks_poll(uuid, int), public.casino_stocks_sell(uuid, int), public.casino_stocks_current(),
  public.casino_slot(bigint), public.casino_heist(bigint)
from public, anon;
grant execute on function
  public.casino_mines_start(bigint, int), public.casino_mines_pick(uuid, int), public.casino_mines_cashout(uuid), public.casino_mines_current(),
  public.casino_chicken_start(bigint, text), public.casino_chicken_step(uuid), public.casino_chicken_cashout(uuid), public.casino_chicken_current(),
  public.casino_stocks_start(bigint, int), public.casino_stocks_poll(uuid, int), public.casino_stocks_sell(uuid, int), public.casino_stocks_current(),
  public.casino_slot(bigint), public.casino_heist(bigint), public.casino_chicken_cfg()
to authenticated;

select 'ok' as eredmeny, public.casino_mines_mult(3, 5) as akna_3_5_szorzo, public.casino_is_game('heist') as kasszafuro;
