-- =============================================================================
-- Movera Pro Coach - Funzionalità di prodotto: metriche giornaliere, wearable,
-- inviti 'pending', bozze nascoste all'atleta, GDPR anamnesi, Storage privato.
-- Richiede: 20261216120000 (schema multi-ruolo) e 20261216130000 (enum 'pending').
-- Idempotente.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. ENUM
-- -----------------------------------------------------------------------------
-- Superset di source e provider: il webhook scrive source = '<provider>' anche
-- per strava/whoop/oura, quindi l'enum li include tutti.
do $$ begin
  create type public.data_source as enum
    ('manual','garmin','apple_health','health_connect','strava','whoop','oura','other');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.wearable_provider as enum
    ('garmin','apple_health','health_connect','strava','whoop','oura');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.wearable_status as enum ('connected','disconnected','error');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.sync_status as enum ('success','partial','error');
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- 2. check_ins = metriche giornaliere (una riga per atleta e giorno)
-- -----------------------------------------------------------------------------
-- weight_kg, sleep_hours, sleep_quality, energy_level, notes, shared esistono già.
alter table public.check_ins
  add column if not exists resting_hr     smallint,
  add column if not exists hrv_ms         numeric(5,1),
  add column if not exists steps          integer,
  add column if not exists active_kcal    integer,
  add column if not exists soreness_level smallint,   -- DOMS / fatica muscolare
  add column if not exists hunger_level   smallint,
  add column if not exists water_liters   numeric(4,2),
  add column if not exists source         public.data_source not null default 'manual',
  -- provenienza per singolo campo, es. {"steps":"garmin","weight_kg":"manual"}:
  -- permette al webhook di NON sovrascrivere i valori inseriti a mano.
  add column if not exists field_sources  jsonb not null default '{}'::jsonb;

do $$ begin
  alter table public.check_ins
    add constraint check_ins_resting_hr_range     check (resting_hr is null or resting_hr between 20 and 250),
    add constraint check_ins_hrv_range            check (hrv_ms is null or hrv_ms between 0 and 500),
    add constraint check_ins_steps_range          check (steps is null or steps between 0 and 200000),
    add constraint check_ins_active_kcal_range    check (active_kcal is null or active_kcal between 0 and 20000),
    add constraint check_ins_soreness_range       check (soreness_level is null or soreness_level between 1 and 10),
    add constraint check_ins_hunger_range         check (hunger_level is null or hunger_level between 1 and 10),
    add constraint check_ins_water_range          check (water_liters is null or water_liters between 0 and 20),
    add constraint check_ins_field_sources_object check (jsonb_typeof(field_sources) = 'object');
exception when duplicate_object then null; end $$;

-- Un client (JWT con sub) non può dichiarare dati come "garmin": solo il backend
-- (service_role / Edge Function, auth.uid() NULL) imposta source e field_sources.
create or replace function public.tg_check_ins_source_guard()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new;                                   -- percorso fidato (webhook)
  end if;

  if tg_op = 'INSERT' then
    new.source := 'manual';
    new.field_sources := '{}'::jsonb;
  else
    -- Se l'atleta corregge a mano un campo sincronizzato, quel campo torna "manuale".
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
      into new.field_sources
      from jsonb_each(old.field_sources) as e
     where to_jsonb(new) -> e.key is not distinct from to_jsonb(old) -> e.key;
    new.source := case when new.field_sources = '{}'::jsonb then 'manual'::public.data_source
                       else old.source end;
  end if;
  return new;
end $$;

drop trigger if exists trg_check_ins_source_guard on public.check_ins;
create trigger trg_check_ins_source_guard
  before insert or update on public.check_ins
  for each row execute function public.tg_check_ins_source_guard();

-- Dati condivisi "in tempo reale": Realtime rispetta l'RLS, quindi coach e
-- nutrizionista attivi ricevono solo le righe con shared = true.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'check_ins') then
    alter publication supabase_realtime add table public.check_ins;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 3. Wearable
-- -----------------------------------------------------------------------------
create table if not exists public.wearable_connections (
  id               uuid primary key default gen_random_uuid(),
  athlete_id       uuid not null references public.profiles(id) on delete cascade,
  provider         public.wearable_provider not null,
  status           public.wearable_status   not null default 'disconnected',
  aggregator       text,                       -- es. 'terra', 'vital', 'rook'; NULL = integrazione diretta
  external_user_id text,
  scopes           text[] not null default '{}',
  last_synced_at   timestamptz,
  last_error       text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  created_by       uuid references auth.users(id) on delete set null,
  constraint wearable_connections_unique unique (athlete_id, provider),
  constraint wearable_connections_id_athlete_unique unique (id, athlete_id)
);

create table if not exists public.wearable_sync_logs (
  id                uuid primary key default gen_random_uuid(),
  connection_id     uuid not null,
  athlete_id        uuid not null,
  provider          public.wearable_provider not null,
  status            public.sync_status not null,
  records_processed integer not null default 0 check (records_processed >= 0),
  error_message     text,
  started_at        timestamptz not null default now(),
  finished_at       timestamptz,
  created_at        timestamptz not null default now(),
  constraint wearable_sync_logs_conn_fk foreign key (connection_id, athlete_id)
    references public.wearable_connections (id, athlete_id) on delete cascade
);

-- Token/credenziali: tabella CHIUSA al client. RLS attiva e nessuna policy +
-- nessun grant ad anon/authenticated => solo service_role (Edge Functions).
-- Produzione: cifrare il contenuto (Supabase Vault / pgsodium) o delegare tutto
-- all'aggregatore e non salvare nulla qui.
create table if not exists public.wearable_credentials (
  connection_id uuid primary key references public.wearable_connections(id) on delete cascade,
  credentials   jsonb not null default '{}'::jsonb,
  expires_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists idx_wearable_conn_athlete on public.wearable_connections (athlete_id);
create index if not exists idx_wearable_conn_created_by on public.wearable_connections (created_by);
create index if not exists idx_wearable_logs_conn on public.wearable_sync_logs (connection_id, started_at desc);
create index if not exists idx_wearable_logs_athlete on public.wearable_sync_logs (athlete_id, started_at desc);

-- Il client non può dichiarare una connessione "connected" né inventare l'ultimo
-- sync: la prima si crea sempre 'disconnected', poi l'Edge Function (OAuth /
-- aggregatore) la porta a 'connected'. Il client può solo scollegare.
create or replace function public.tg_wearable_connection_guard()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new;                                   -- percorso fidato (Edge Function)
  end if;

  if tg_op = 'INSERT' then
    new.status := 'disconnected';
    new.external_user_id := null;
    new.last_synced_at := null;
    new.last_error := null;
    new.scopes := '{}';
    new.aggregator := null;
  else
    if new.provider <> old.provider then
      raise exception 'provider is immutable' using errcode = '42501';
    end if;
    if new.status is distinct from old.status and new.status <> 'disconnected' then
      raise exception 'clients can only set status to disconnected' using errcode = '42501';
    end if;
    new.external_user_id := old.external_user_id;
    new.last_synced_at   := old.last_synced_at;
    new.last_error       := old.last_error;
    new.scopes           := old.scopes;
    new.aggregator       := old.aggregator;
  end if;
  return new;
end $$;

-- Quando una connessione passa a 'disconnected' i token vengono cancellati.
create or replace function public.tg_wearable_disconnect_cleanup()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'disconnected' and old.status <> 'disconnected' then
    delete from public.wearable_credentials where connection_id = new.id;
  end if;
  return null;
end $$;

drop trigger if exists trg_wearable_connection_guard on public.wearable_connections;
create trigger trg_wearable_connection_guard
  before insert or update on public.wearable_connections
  for each row execute function public.tg_wearable_connection_guard();

drop trigger if exists trg_wearable_disconnect_cleanup on public.wearable_connections;
create trigger trg_wearable_disconnect_cleanup
  after update on public.wearable_connections
  for each row execute function public.tg_wearable_disconnect_cleanup();

drop trigger if exists trg_audit on public.wearable_connections;
create trigger trg_audit before insert or update on public.wearable_connections
  for each row execute function public.tg_audit();

drop trigger if exists trg_forbid_athlete_change on public.wearable_connections;
create trigger trg_forbid_athlete_change before update on public.wearable_connections
  for each row execute function public.tg_forbid_athlete_change();

-- Privilegi
revoke all on public.wearable_connections, public.wearable_sync_logs, public.wearable_credentials from anon, public;
revoke all on public.wearable_credentials from authenticated;
grant select, insert, update, delete on public.wearable_connections to authenticated;
grant select on public.wearable_sync_logs to authenticated;          -- scritta solo dal backend
grant all on public.wearable_connections, public.wearable_sync_logs, public.wearable_credentials to service_role;
revoke execute on function public.tg_check_ins_source_guard(), public.tg_wearable_connection_guard(),
  public.tg_wearable_disconnect_cleanup() from public, anon, authenticated;

alter table public.wearable_connections enable row level security;
alter table public.wearable_sync_logs   enable row level security;
alter table public.wearable_credentials enable row level security;   -- nessuna policy: deny-all

-- wearable_connections: atleta CRUD (con i limiti del trigger); coach e
-- nutrizionista ATTIVI solo SELECT (quale dispositivo, stato, ultimo sync).
drop policy if exists wearable_conn_select on public.wearable_connections;
create policy wearable_conn_select on public.wearable_connections for select to authenticated
  using (athlete_id = (select auth.uid()) or athlete_id in (select public.my_athlete_ids()));
drop policy if exists wearable_conn_insert on public.wearable_connections;
create policy wearable_conn_insert on public.wearable_connections for insert to authenticated
  with check (athlete_id = (select auth.uid()));
drop policy if exists wearable_conn_update on public.wearable_connections;
create policy wearable_conn_update on public.wearable_connections for update to authenticated
  using (athlete_id = (select auth.uid())) with check (athlete_id = (select auth.uid()));
drop policy if exists wearable_conn_delete on public.wearable_connections;
create policy wearable_conn_delete on public.wearable_connections for delete to authenticated
  using (athlete_id = (select auth.uid()));

-- wearable_sync_logs: l'atleta legge i propri; nessuna policy di scrittura.
drop policy if exists wearable_logs_select on public.wearable_sync_logs;
create policy wearable_logs_select on public.wearable_sync_logs for select to authenticated
  using (athlete_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- 4. Inviti: workflow 'pending'
-- -----------------------------------------------------------------------------
--   professionista --invite_athlete()--> pending
--   atleta: pending -> active (accetta) | ended (rifiuta)
--   solo 'active' sblocca la visibilità dei dati (my_athlete_ids filtra status='active')
alter table public.athlete_assignments alter column status set default 'pending';

-- Transizioni consentite ai client (admin e backend, cioè auth.uid() NULL, sono liberi).
--   pending : atleta -> active|ended        professionista -> ended (annulla invito)
--   active  : atleta/professionista -> paused|ended
--   paused  : atleta -> active|ended        professionista -> ended
--   ended   : terminale (solo admin può riaprire)
create or replace function public.tg_validate_assignment()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  _uid        uuid := (select auth.uid());
  _is_athlete boolean;
  _is_pro     boolean;
  _allowed    boolean;
  _needed     public.app_role;
  _check_role boolean;
begin
  if tg_op = 'UPDATE' then
    if new.athlete_id <> old.athlete_id
       or new.professional_id <> old.professional_id
       or new.assignment_type <> old.assignment_type then
      raise exception 'athlete_id, professional_id and assignment_type are immutable'
        using errcode = '42501';
    end if;

    if _uid is not null and not public.is_admin() then
      new.started_at := old.started_at;
      if new.status is distinct from old.status then
        _is_athlete := (_uid = new.athlete_id);
        _is_pro     := (_uid = new.professional_id);
        _allowed := case old.status
          when 'pending' then (_is_athlete and new.status in ('active', 'ended'))
                              or (_is_pro and new.status = 'ended')
          when 'active'  then (_is_athlete or _is_pro) and new.status in ('paused', 'ended')
          when 'paused'  then (_is_athlete and new.status in ('active', 'ended'))
                              or (_is_pro and new.status = 'ended')
          else false
        end;
        if not coalesce(_allowed, false) then
          raise exception 'status transition % -> % not allowed', old.status, new.status
            using errcode = '42501';
        end if;
      end if;
    end if;
  end if;

  -- Ruoli richiesti: all'inserimento e a ogni (ri)attivazione.
  _check_role := (tg_op = 'INSERT');
  if tg_op = 'UPDATE' then
    _check_role := (new.status = 'active' and old.status <> 'active');
  end if;

  if _check_role then
    _needed := case new.assignment_type
                 when 'coaching' then 'coach'::public.app_role
                 else 'nutrizionista'::public.app_role
               end;
    if not exists (select 1 from public.user_roles where user_id = new.professional_id and role = _needed) then
      raise exception 'professional % does not have role %', new.professional_id, _needed;
    end if;
    if not exists (select 1 from public.user_roles where user_id = new.athlete_id and role = 'atleta') then
      raise exception 'athlete % does not have role atleta', new.athlete_id;
    end if;
  end if;

  if new.status = 'ended' then
    new.ended_at := coalesce(new.ended_at, current_date);
  else
    new.ended_at := null;
  end if;
  return new;
end $$;

-- Partecipanti: aggiornano le proprie righe; le TRANSIZIONI le controlla il trigger
-- (una policy WITH CHECK non vede la riga precedente).
drop policy if exists assignments_update on public.athlete_assignments;
create policy assignments_update on public.athlete_assignments for update to authenticated
  using (public.is_admin() or athlete_id = (select auth.uid()) or professional_id = (select auth.uid()))
  with check (public.is_admin() or athlete_id = (select auth.uid()) or professional_id = (select auth.uid()));

-- L'atleta vede il profilo di chi lo ha invitato (anche 'pending'/'paused'),
-- il professionista vede l'atleta solo da 'active' (my_athlete_ids).
create or replace function public.my_professional_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select aa.professional_id
  from public.athlete_assignments aa
  where aa.athlete_id = (select auth.uid()) and aa.status <> 'ended'
$$;

-- Unico punto d'ingresso per invitare: cerca l'atleta per email (il client non
-- può leggere auth.users) e crea l'invito 'pending'.
-- Risponde SEMPRE allo stesso modo, trovi o no l'utente: niente enumerazione email.
-- Un invito rifiutato/chiuso ('ended') NON viene riaperto: lo fa solo l'admin.
create or replace function public.invite_athlete(_email text, _type public.assignment_type)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _uid     uuid := (select auth.uid());
  _needed  public.app_role;
  _athlete uuid;
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  _needed := case _type when 'coaching' then 'coach'::public.app_role
                        else 'nutrizionista'::public.app_role end;
  if not exists (select 1 from public.user_roles where user_id = _uid and role = _needed) then
    raise exception 'role % required to invite for %', _needed, _type using errcode = '42501';
  end if;

  select u.id into _athlete from auth.users u where u.email = lower(btrim(_email)) limit 1;

  if _athlete is null or _athlete = _uid
     or not exists (select 1 from public.user_roles where user_id = _athlete and role = 'atleta') then
    return;
  end if;

  insert into public.athlete_assignments (athlete_id, professional_id, assignment_type, status)
  values (_athlete, _uid, _type, 'pending')
  on conflict (athlete_id, professional_id, assignment_type) do nothing;
end $$;

revoke execute on function public.invite_athlete(text, public.assignment_type) from public, anon;
grant  execute on function public.invite_athlete(text, public.assignment_type) to authenticated;
revoke execute on function public.my_professional_ids() from public, anon;
grant  execute on function public.my_professional_ids() to authenticated;

-- -----------------------------------------------------------------------------
-- 5. GDPR (anamnesi) e bozze nascoste all'atleta
-- -----------------------------------------------------------------------------
-- L'atleta legge la PROPRIA anamnesi (solo lettura). La policy del nutrizionista resta.
drop policy if exists nutrition_anamnesis_select_athlete on public.nutrition_anamnesis;
create policy nutrition_anamnesis_select_athlete on public.nutrition_anamnesis for select to authenticated
  using (athlete_id = (select auth.uid()));

-- Bozze ('draft'): l'atleta vede solo piani non in bozza (active/archived) e i
-- relativi blocchi/esercizi/pasti. I professionisti attivi vedono tutto.
drop policy if exists workout_plans_select on public.workout_plans;
create policy workout_plans_select on public.workout_plans for select to authenticated
  using ((athlete_id = (select auth.uid()) and status <> 'draft')
         or athlete_id in (select public.my_athlete_ids()));

drop policy if exists workout_blocks_select on public.workout_blocks;
create policy workout_blocks_select on public.workout_blocks for select to authenticated
  using ((athlete_id = (select auth.uid())
          and exists (select 1 from public.workout_plans p where p.id = plan_id and p.status <> 'draft'))
         or athlete_id in (select public.my_athlete_ids()));

drop policy if exists workout_exercises_select on public.workout_exercises;
create policy workout_exercises_select on public.workout_exercises for select to authenticated
  using ((athlete_id = (select auth.uid())
          and exists (select 1 from public.workout_blocks b
                      join public.workout_plans p on p.id = b.plan_id
                      where b.id = block_id and p.status <> 'draft'))
         or athlete_id in (select public.my_athlete_ids()));

drop policy if exists nutrition_plans_select on public.nutrition_plans;
create policy nutrition_plans_select on public.nutrition_plans for select to authenticated
  using ((athlete_id = (select auth.uid()) and status <> 'draft')
         or athlete_id in (select public.my_athlete_ids()));

drop policy if exists nutrition_meals_select on public.nutrition_meals;
create policy nutrition_meals_select on public.nutrition_meals for select to authenticated
  using ((athlete_id = (select auth.uid())
          and exists (select 1 from public.nutrition_plans p where p.id = plan_id and p.status <> 'draft'))
         or athlete_id in (select public.my_athlete_ids()));

-- -----------------------------------------------------------------------------
-- 6. Storage: 3 bucket privati, path  {athlete_id}/{...}/{filename}
-- -----------------------------------------------------------------------------
--   progress-photos : atleta CRUD (propria cartella)  | coach + nutrizionista attivi SELECT
--   workout-files   : coach attivo CRUD               | atleta (proprio) + nutrizionista attivo SELECT
--   nutrition-files : nutrizionista attivo CRUD       | atleta (proprio) + coach attivo SELECT
-- Si accede solo con Signed URL (bucket non pubblici).
do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'schema storage assente: sezione Storage saltata';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
    ('progress-photos', 'progress-photos', false, 10485760,
       array['image/jpeg','image/png','image/webp','image/heic']),
    ('workout-files',   'workout-files',   false, 26214400,
       array['application/pdf','image/jpeg','image/png','image/webp','video/mp4']),
    ('nutrition-files', 'nutrition-files', false, 26214400,
       array['application/pdf','image/jpeg','image/png','image/webp'])
  on conflict (id) do update
    set public = false,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

  -- primo segmento del path = athlete_id (testo: nessun cast che possa fallire)
  -- own   : cartella dell'utente corrente
  -- coach : cartelle degli atleti seguiti come coach   (idem nutrizionista)
  declare
    own   text := '(storage.foldername(name))[1] = (select auth.uid())::text';
    coach text := '(storage.foldername(name))[1] in (select a.id::text from public.my_athlete_ids(''coaching'') as a(id))';
    nutri text := '(storage.foldername(name))[1] in (select a.id::text from public.my_athlete_ids(''nutrition'') as a(id))';
    anypro text := '(storage.foldername(name))[1] in (select a.id::text from public.my_athlete_ids() as a(id))';
    spec  record;
  begin
    for spec in select * from (values
      -- bucket, "scrittore", "lettori in sola lettura" (espressione OR)
      ('progress-photos', own,   anypro),
      ('workout-files',   coach, own || ' or ' || nutri),
      ('nutrition-files', nutri, own || ' or ' || coach)
    ) as v(bucket, writer, reader)
    loop
      execute format('drop policy if exists %I on storage.objects', spec.bucket || '_select');
      execute format($p$create policy %I on storage.objects for select to authenticated
        using (bucket_id = %L and ((%s) or (%s)))$p$,
        spec.bucket || '_select', spec.bucket, spec.writer, spec.reader);

      execute format('drop policy if exists %I on storage.objects', spec.bucket || '_insert');
      execute format($p$create policy %I on storage.objects for insert to authenticated
        with check (bucket_id = %L and (%s))$p$,
        spec.bucket || '_insert', spec.bucket, spec.writer);

      execute format('drop policy if exists %I on storage.objects', spec.bucket || '_update');
      execute format($p$create policy %I on storage.objects for update to authenticated
        using (bucket_id = %L and (%s)) with check (bucket_id = %L and (%s))$p$,
        spec.bucket || '_update', spec.bucket, spec.writer, spec.bucket, spec.writer);

      execute format('drop policy if exists %I on storage.objects', spec.bucket || '_delete');
      execute format($p$create policy %I on storage.objects for delete to authenticated
        using (bucket_id = %L and (%s))$p$,
        spec.bucket || '_delete', spec.bucket, spec.writer);
    end loop;
  end;
end $$;
