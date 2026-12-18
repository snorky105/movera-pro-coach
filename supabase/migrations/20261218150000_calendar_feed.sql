-- =============================================================================
-- Movera Pro Coach - Calendario sul telefono: feed ICS personale in abbonamento.
-- Richiede: 20261217130000 (my_athlete_ids con consenso). Idempotente.
--
--   1. calendar_feeds        un codice segreto per utente: chi ha il link legge il calendario
--   2. calendar_token()      l'utente legge il proprio codice o lo rigenera
--   3. calendar_feed(codice) eventi per la Edge Function calendar-feed, solo service_role
-- Per tornare indietro: supabase/rollback/20261218150000_calendar_feed.down.sql
-- =============================================================================

create table if not exists public.calendar_feeds (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  token      text not null unique check (token ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
-- Nessun accesso diretto: si passa dalle due funzioni.
revoke all on public.calendar_feeds from public, anon, authenticated;
grant all on public.calendar_feeds to service_role;
alter table public.calendar_feeds enable row level security;

create or replace function public.calendar_token(_rotate boolean default false)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  _uid   uuid := (select auth.uid());
  -- Due UUID casuali: 244 bit, non si può indovinare.
  _new   text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  _token text;
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  insert into public.calendar_feeds as f (user_id, token) values (_uid, _new)
  on conflict (user_id) do update set
    token      = case when _rotate then excluded.token else f.token end,
    created_at = case when _rotate then now() else f.created_at end
  returning token into _token;
  return _token;
end $$;
revoke execute on function public.calendar_token(boolean) from public, anon;
grant execute on function public.calendar_token(boolean) to authenticated;

-- NULL = codice sconosciuto o rigenerato. Solo ciò che serve in un calendario: niente note né
-- dati sanitari, perché il contenuto esce da Movera verso Apple, Google o altri.
create or replace function public.calendar_feed(_token text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  _uid    uuid := (select user_id from public.calendar_feeds where token = _token);
  _today  date := (now() at time zone 'Europe/Rome')::date;
  _events jsonb;
begin
  if _uid is null then return null; end if;
  -- Da qui la funzione vede gli atleti che vedrebbe l'utente: collegamento e consenso si
  -- controllano in un posto solo, my_athlete_ids(). Vale fino alla fine della transazione.
  perform set_config('request.jwt.claim.sub', _uid::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', _uid, 'role', 'authenticated')::text, true);

  select coalesce(jsonb_agg(e.event order by e.event ->> 'start', e.event ->> 'id'), '[]') into _events
  from (
    select jsonb_build_object('id', w.id, 'kind', 'workout', 'start', w.day, 'title', concat_ws(' - ', p.title, b.title),
             'person', case when w.athlete_id <> _uid then a.full_name end, 'updated_at', w.updated_at) as event
    from public.planned_workouts w
    join public.workout_plans p on p.id = w.plan_id
    join public.profiles a on a.id = w.athlete_id
    left join public.workout_blocks b on b.id = w.block_id
    where w.day between _today - 90 and _today + 365
      and (w.day < _today or p.status = 'active') -- come nel calendario dell'app
      and (w.athlete_id = _uid or w.athlete_id in (select public.my_athlete_ids()))
    union all
    select jsonb_build_object('id', x.id, 'kind', 'appointment', 'start', x.starts_at, 'minutes', x.duration_min,
             'title', x.title, 'person', o.full_name, 'place', x.place, 'cancelled', x.cancelled_at is not null,
             'updated_at', x.updated_at)
    from public.appointments x
    join public.profiles o on o.id = case when x.athlete_id = _uid then x.professional_id else x.athlete_id end
    where _uid in (x.professional_id, x.athlete_id) and x.starts_at between now() - interval '90 days' and now() + interval '365 days'
  ) e;
  return _events;
end $$;
revoke execute on function public.calendar_feed(text) from public, anon, authenticated;
grant execute on function public.calendar_feed(text) to service_role;
