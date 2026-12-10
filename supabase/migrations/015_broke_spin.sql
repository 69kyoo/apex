-- =====================================================================
--  015 — Csődkerék: ingyen pörgetés annak, akinek elfogyott a pénze
--  Csak akkor pörgethető, ha 10 coin alatt van az egyenleg, és nincs
--  folyamatban lévő játék (Crash, Blackjack). Nincs várakozási idő:
--  amíg csóró vagy, újra és újra pörgetheted.
--  A legkevésbé megérős kerék: 35% eséllyel semmi, a fődíj 500 coin,
--  átlagosan kb. 30 coin egy pörgetés.
--
--  Előfeltétel: 010_pay_freespin.sql
--  Futtatás: Supabase Dashboard → SQL Editor → beilleszt → Run
--  Többször is lefuttatható.
-- =====================================================================

alter table public.casino_wallets add column if not exists fs_broke timestamptz;

create or replace function public.casino_fs_config()
returns jsonb language sql immutable as $$
  select '{
    "hourly": {"secs": 3600,   "values": [20,30,50,75,100,150,250,500,1000]},
    "daily":  {"secs": 86400,  "values": [200,300,500,750,1000,1500,2500,5000,10000]},
    "weekly": {"secs": 604800, "values": [1500,2500,4000,6000,8000,12000,20000,40000,100000]},
    "broke":  {"secs": 0,      "values": [0,10,25,50,100,200,500], "weights": [35,25,18,11,7,3,1]},
    "weights": [24,20,18,13,10,7,5,2,1]
  }'::jsonb;
$$;

-- Jogosult-e a csődkerékre: 10 coin alatt, és nincs félbehagyott játéka
create or replace function public.casino_broke(w public.casino_wallets)
returns boolean language sql stable security definer set search_path = public as $$
  select w.balance < 10 and not exists (select 1 from casino_live l where l.user_id = w.user_id and not l.done);
$$;

create or replace function public.casino_fs_status(w public.casino_wallets)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cfg jsonb := casino_fs_config(); k text; lst timestamptz; nxt timestamptz; res jsonb := '{}'; ok boolean;
begin
  foreach k in array array['hourly','daily','weekly','broke'] loop
    lst := case k when 'hourly' then w.fs_hourly when 'daily' then w.fs_daily when 'weekly' then w.fs_weekly else w.fs_broke end;
    nxt := lst + make_interval(secs => (cfg->k->>'secs')::int);
    ok := k <> 'broke' or casino_broke(w);
    res := res || jsonb_build_object(k, jsonb_build_object(
      'ready', ok and (lst is null or nxt <= now()),
      'eligible', ok,
      'next', case when lst is null or nxt <= now() then null else nxt end,
      'values', cfg->k->'values', 'weights', coalesce(cfg->k->'weights', cfg->'weights')));
  end loop;
  return res;
end $$;

create or replace function public.casino_freespin(p_kind text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w public.casino_wallets; cfg jsonb := casino_fs_config(); vals jsonb; wts jsonb;
  lst timestamptz; cd int; total numeric := 0; r numeric; i int; idx int := 0; amt bigint;
begin
  if p_kind not in ('hourly','daily','weekly','broke') then raise exception 'Ismeretlen pörgetés.'; end if;
  w := casino_wallet_lock();
  if p_kind = 'broke' and w.balance >= 10 then
    raise exception 'A Csődkereket csak akkor pörgetheted, ha 10 coin alá fogyott az egyenleged.';
  end if;
  if p_kind = 'broke' and not casino_broke(w) then
    raise exception 'Előbb fejezd be a folyamatban lévő játékodat.';
  end if;
  vals := cfg->p_kind->'values'; wts := coalesce(cfg->p_kind->'weights', cfg->'weights'); cd := (cfg->p_kind->>'secs')::int;
  lst := case p_kind when 'hourly' then w.fs_hourly when 'daily' then w.fs_daily when 'weekly' then w.fs_weekly else w.fs_broke end;
  if lst is not null and lst + make_interval(secs => cd) > now() then
    raise exception 'Ezt a pörgetést még nem használhatod. Nézz vissza később.';
  end if;

  for i in 0..jsonb_array_length(wts) - 1 loop total := total + (wts->>i)::numeric; end loop;
  r := casino_rand() * total;
  for i in 0..jsonb_array_length(wts) - 1 loop
    r := r - (wts->>i)::numeric;
    if r < 0 then idx := i; exit; end if;
    idx := i;
  end loop;
  amt := (vals->>idx)::bigint;

  update casino_wallets set balance = balance + amt, updated_at = now(),
         fs_hourly = case when p_kind = 'hourly' then now() else fs_hourly end,
         fs_daily  = case when p_kind = 'daily'  then now() else fs_daily  end,
         fs_weekly = case when p_kind = 'weekly' then now() else fs_weekly end,
         fs_broke  = case when p_kind = 'broke'  then now() else fs_broke  end
   where user_id = w.user_id returning * into w;
  insert into casino_rounds (user_id, game, bet, payout, detail)
    values (w.user_id, 'freespin', 0, amt, jsonb_build_object('kind', p_kind, 'index', idx));
  return jsonb_build_object('balance', w.balance, 'amount', amt, 'index', idx, 'kind', p_kind,
                            'freespins', casino_fs_status(w));
end $$;

revoke all on function public.casino_broke(public.casino_wallets), public.casino_fs_status(public.casino_wallets) from public, anon, authenticated;
grant execute on function public.casino_freespin(text), public.casino_fs_config() to authenticated;

select 'ok' as eredmeny, public.casino_fs_config()->'broke'->'values' as csodkerek;
