-- =============================================================================
-- Movera Pro Coach - Giorni di allenamento, appuntamenti e notifiche nell'app.
-- Richiede: tutte le migrazioni fino a 20261216270000. Idempotente. Postgres 15+.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Giorni di allenamento
-- -----------------------------------------------------------------------------
-- Un giorno indica una scheda dell'atleta e, se serve, un solo blocco (block_id NULL =
-- scheda intera). "Svolto" non si salva: risulta dalle serie registrate quel giorno.
do $$ begin
  alter table public.workout_blocks add constraint workout_blocks_id_plan_unique unique (id, plan_id);
exception when duplicate_object or duplicate_table then null; end $$;

create table if not exists public.planned_workouts (
  id         uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  plan_id    uuid not null,
  block_id   uuid,
  day        date not null,
  notes      text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  constraint planned_workouts_plan_fk foreign key (plan_id, athlete_id)
    references public.workout_plans (id, athlete_id) on delete cascade,
  constraint planned_workouts_block_fk foreign key (block_id, plan_id)
    references public.workout_blocks (id, plan_id) on delete cascade,
  constraint planned_workouts_unique unique nulls not distinct (athlete_id, day, plan_id, block_id)
);
create index if not exists idx_planned_workouts_plan on public.planned_workouts (plan_id, athlete_id);
create index if not exists idx_planned_workouts_block on public.planned_workouts (block_id, plan_id);
create index if not exists idx_planned_workouts_created_by on public.planned_workouts (created_by);

drop trigger if exists trg_audit on public.planned_workouts;
create trigger trg_audit before insert or update on public.planned_workouts
  for each row execute function public.tg_audit();
drop trigger if exists trg_forbid_athlete_change on public.planned_workouts;
create trigger trg_forbid_athlete_change before update on public.planned_workouts
  for each row execute function public.tg_forbid_athlete_change();

-- L'utente corrente è seguito da un coach? Stesse condizioni di my_athlete_ids().
create or replace function public.i_have_a_coach()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.athlete_assignments aa
    join public.user_roles ur on ur.user_id = aa.professional_id and ur.role = 'coach'
    where aa.athlete_id = (select auth.uid()) and aa.assignment_type = 'coaching' and aa.status = 'active')
$$;
revoke execute on function public.i_have_a_coach() from public, anon;
grant  execute on function public.i_have_a_coach() to authenticated;

revoke all on public.planned_workouts from public, anon, authenticated;
grant select, insert, update, delete on public.planned_workouts to authenticated;
grant all on public.planned_workouts to service_role;
alter table public.planned_workouts enable row level security;

-- Scrive il coach attivo; l'atleta solo quando non ne ha uno. Si programmano solo schede
-- attive, altrimenti l'atleta avrebbe in calendario una scheda che non può aprire.
do $$
declare
  _who  text := $p$((athlete_id = (select auth.uid()) and not (select public.i_have_a_coach()))
                 or athlete_id in (select public.my_athlete_ids('coaching')))$p$;
  _plan text := $p$ and exists (select 1 from public.workout_plans p where p.id = plan_id and p.status = 'active')$p$;
begin
  drop policy if exists planned_workouts_select on public.planned_workouts;
  create policy planned_workouts_select on public.planned_workouts for select to authenticated
    using (athlete_id = (select auth.uid()) or athlete_id in (select public.my_athlete_ids()));
  drop policy if exists planned_workouts_insert on public.planned_workouts;
  execute format('create policy planned_workouts_insert on public.planned_workouts for insert to authenticated with check (%s)', _who || _plan);
  drop policy if exists planned_workouts_update on public.planned_workouts;
  execute format('create policy planned_workouts_update on public.planned_workouts for update to authenticated using (%s) with check (%s)', _who, _who || _plan);
  drop policy if exists planned_workouts_delete on public.planned_workouts;
  execute format('create policy planned_workouts_delete on public.planned_workouts for delete to authenticated using (%s)', _who);
end $$;

-- Programma una scheda in un periodo: sostituisce i suoi giorni in quel periodo, lasciando
-- stare le altre schede. SECURITY INVOKER: valgono le policy qui sopra.
-- _items: [{"day": "2027-01-04", "block_id": "..."|null}, ...]
create or replace function public.schedule_workouts(_athlete_id uuid, _plan_id uuid, _from date, _to date, _items jsonb)
returns void language plpgsql set search_path = ''
as $$
begin
  if _from is null or _to is null or _to < _from or _to - _from > 366 then
    raise exception 'invalid period' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(_items) i where (i ->> 'day')::date not between _from and _to) then
    raise exception 'day outside the period' using errcode = '22023';
  end if;
  delete from public.planned_workouts
   where athlete_id = _athlete_id and plan_id = _plan_id and day between _from and _to;
  insert into public.planned_workouts (athlete_id, plan_id, block_id, day)
  select _athlete_id, _plan_id, nullif(i ->> 'block_id', '')::uuid, (i ->> 'day')::date
  from jsonb_array_elements(_items) i;
end $$;
revoke execute on function public.schedule_workouts(uuid, uuid, date, date, jsonb) from public, anon;
grant  execute on function public.schedule_workouts(uuid, uuid, date, date, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Appuntamenti: li crea il professionista, li può annullare anche l'atleta
-- -----------------------------------------------------------------------------
create table if not exists public.appointments (
  id              uuid primary key default gen_random_uuid(),
  professional_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  athlete_id      uuid not null references public.profiles(id) on delete cascade,
  title           text not null check (char_length(btrim(title)) between 1 and 120),
  starts_at       timestamptz not null,
  duration_min    integer not null default 60 check (duration_min between 5 and 1440),
  place           text check (char_length(place) <= 300), -- luogo o link della videochiamata
  notes           text check (char_length(notes) <= 1000), -- le leggono entrambi
  cancelled_at    timestamptz,
  cancelled_by    uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint appointments_two_people check (professional_id <> athlete_id)
);
create index if not exists idx_appointments_professional on public.appointments (professional_id, starts_at);
create index if not exists idx_appointments_athlete on public.appointments (athlete_id, starts_at);
create index if not exists idx_appointments_cancelled_by on public.appointments (cancelled_by);

revoke all on public.appointments from public, anon, authenticated;
grant select on public.appointments to authenticated;
grant insert (athlete_id, title, starts_at, duration_min, place, notes),
      update (title, starts_at, duration_min, place, notes) on public.appointments to authenticated;
grant all on public.appointments to service_role;
alter table public.appointments enable row level security;

drop policy if exists appointments_select on public.appointments;
create policy appointments_select on public.appointments for select to authenticated
  using (professional_id = (select auth.uid()) or athlete_id = (select auth.uid()));
drop policy if exists appointments_insert on public.appointments;
create policy appointments_insert on public.appointments for insert to authenticated
  with check (professional_id = (select auth.uid()) and athlete_id in (select public.my_athlete_ids()));
drop policy if exists appointments_update on public.appointments;
create policy appointments_update on public.appointments for update to authenticated
  using (professional_id = (select auth.uid()) and cancelled_at is null and athlete_id in (select public.my_athlete_ids()))
  with check (professional_id = (select auth.uid()) and athlete_id in (select public.my_athlete_ids()));

create or replace function public.cancel_appointment(_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _uid uuid := (select auth.uid());
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  update public.appointments set cancelled_at = now(), cancelled_by = _uid, updated_at = now()
   where id = _id and cancelled_at is null and _uid in (professional_id, athlete_id);
  if not found then
    raise exception 'appointment not found' using errcode = '42501';
  end if;
end $$;
revoke execute on function public.cancel_appointment(uuid) from public, anon;
grant  execute on function public.cancel_appointment(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Notifiche: le scrivono solo i trigger, ognuno legge e segna le proprie
-- -----------------------------------------------------------------------------
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  actor_id   uuid references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('workout.activated', 'nutrition.activated', 'schedule.updated',
                                           'appointment.created', 'appointment.updated', 'appointment.cancelled')),
  entity_id  uuid,
  detail     text,
  event_at   timestamptz, -- data dell'appuntamento, da mostrare nel fuso di chi legge
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index if not exists idx_notifications_user on public.notifications (user_id, created_at desc);
create index if not exists idx_notifications_actor on public.notifications (actor_id);

revoke all on public.notifications from public, anon, authenticated;
grant select, update (read_at) on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Se lo stesso avviso è ancora da leggere lo aggiorna: dieci salvataggi sono una notifica.
create or replace function public.notify_user(
  _user uuid, _kind text, _entity uuid, _detail text default null, _event_at timestamptz default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _actor uuid := (select p.id from public.profiles p where p.id = (select auth.uid()));
begin
  if _actor is null or _actor = _user or not exists (select 1 from public.profiles where id = _user) then
    return;
  end if;
  update public.notifications set created_at = now(), detail = left(_detail, 200), event_at = _event_at
   where user_id = _user and actor_id = _actor and kind = _kind and entity_id = _entity and read_at is null;
  if not found then
    delete from public.notifications where user_id = _user and created_at < now() - interval '90 days';
    insert into public.notifications (user_id, actor_id, kind, entity_id, detail, event_at)
    values (_user, _actor, _kind, _entity, left(_detail, 200), _event_at);
  end if;
end $$;

create or replace function public.tg_notify_plan()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform public.notify_user(new.athlete_id,
    case tg_table_name when 'workout_plans' then 'workout.activated' else 'nutrition.activated' end, new.id, new.title);
  return null;
end $$;
do $$
declare
  t text;
begin
  foreach t in array array['workout_plans', 'nutrition_plans'] loop
    execute format('drop trigger if exists trg_notify_insert on public.%I', t);
    execute format('create trigger trg_notify_insert after insert on public.%I
                    for each row when (new.status = ''active'') execute function public.tg_notify_plan()', t);
    execute format('drop trigger if exists trg_notify_update on public.%I', t);
    execute format('create trigger trg_notify_update after update on public.%I
                    for each row when (new.status = ''active'' and old.status <> ''active'') execute function public.tg_notify_plan()', t);
  end loop;
end $$;

-- Una volta per istruzione: un mese programmato sono decine di righe ma un solo avviso.
create or replace function public.tg_notify_schedule()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  r record;
begin
  for r in select distinct athlete_id from changed loop
    perform public.notify_user(r.athlete_id, 'schedule.updated', r.athlete_id);
  end loop;
  return null;
end $$;
drop trigger if exists trg_notify_insert on public.planned_workouts;
create trigger trg_notify_insert after insert on public.planned_workouts
  referencing new table as changed for each statement execute function public.tg_notify_schedule();
drop trigger if exists trg_notify_update on public.planned_workouts;
create trigger trg_notify_update after update on public.planned_workouts
  referencing new table as changed for each statement execute function public.tg_notify_schedule();
drop trigger if exists trg_notify_delete on public.planned_workouts;
create trigger trg_notify_delete after delete on public.planned_workouts
  referencing old table as changed for each statement execute function public.tg_notify_schedule();

create or replace function public.tg_appointment()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  _kind text;
begin
  if tg_op = 'INSERT' then
    _kind := 'appointment.created';
  elsif new.cancelled_at is not null and old.cancelled_at is null then
    _kind := 'appointment.cancelled';
  elsif (new.title, new.starts_at, new.duration_min, new.place, new.notes)
        is distinct from (old.title, old.starts_at, old.duration_min, old.place, old.notes) then
    _kind := 'appointment.updated';
  else
    return null;
  end if;
  perform public.notify_user(
    case when (select auth.uid()) = new.professional_id then new.athlete_id else new.professional_id end,
    _kind, new.id, new.title, new.starts_at);
  return null;
end $$;
drop trigger if exists trg_notify on public.appointments;
create trigger trg_notify after insert or update on public.appointments
  for each row execute function public.tg_appointment();

create or replace function public.tg_touch()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists trg_touch on public.appointments;
create trigger trg_touch before update on public.appointments for each row execute function public.tg_touch();

revoke execute on function public.notify_user(uuid, text, uuid, text, timestamptz), public.tg_notify_plan(),
  public.tg_notify_schedule(), public.tg_appointment(), public.tg_touch() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. Copia dei dati: come in 20261216270000, più le tabelle nuove
-- -----------------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb language plpgsql stable set search_path = ''
as $$
declare
  _uid    uuid := (select auth.uid());
  _out    jsonb := '{}';
  _rows   jsonb;
  _log    jsonb := '[]';
  _before bigint;
  r       record;
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  for r in select * from (values
      ('profiles', 'id'), ('user_roles', 'user_id'), ('professional_profiles', 'user_id'),
      ('athlete_assignments', 'athlete_id'), ('athlete_assignments', 'professional_id'),
      ('assignment_invitations', 'professional_id'),
      ('check_ins', 'athlete_id'), ('body_measurements', 'athlete_id'), ('journal_entries', 'athlete_id'),
      ('food_diary_entries', 'athlete_id'), ('workout_plans', 'athlete_id'), ('workout_blocks', 'athlete_id'),
      ('workout_exercises', 'athlete_id'), ('workout_set_logs', 'athlete_id'), ('nutrition_plans', 'athlete_id'),
      ('nutrition_meals', 'athlete_id'), ('nutrition_anamnesis', 'athlete_id'),
      ('custom_exercises', 'user_id'), ('workout_templates', 'created_by'),
      ('planned_workouts', 'athlete_id'), ('appointments', 'athlete_id'), ('appointments', 'professional_id'),
      ('notifications', 'user_id'),
      ('coaching_notes', 'created_by'), ('nutrition_notes', 'created_by'), ('athletes', 'coach_id'), ('athlete_daily_logs', 'coach_id')
    ) as v(t, c)
  loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x where x.%I = $1', r.t, r.c)
      into _rows using _uid;
    _out := _out || jsonb_build_object(r.t, coalesce(_out -> r.t, '[]') || _rows);
  end loop;

  loop
    select jsonb_agg(to_jsonb(a) order by a.id desc), min(a.id) into _rows, _before
    from public.get_activity(false, null, _before, 100) a;
    exit when _rows is null;
    _log := _log || _rows;
  end loop;
  return _out || jsonb_build_object('activity', _log);
end $$;
