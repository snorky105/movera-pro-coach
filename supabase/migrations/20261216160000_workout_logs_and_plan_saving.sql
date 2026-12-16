-- =============================================================================
-- Movera Pro Coach - Fase 3: carichi eseguiti, salvataggio atomico dei piani,
-- email leggibile sugli inviti in attesa.
-- Richiede: 20261216150000. Idempotente. Serve Postgres 15+ (ON DELETE SET NULL
-- su una sola colonna di una FK composita).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. workout_set_logs: serie eseguite dall'atleta
-- -----------------------------------------------------------------------------
do $$ begin
  alter table public.workout_exercises
    add constraint workout_exercises_id_athlete_unique unique (id, athlete_id);
exception when duplicate_object or duplicate_table then null; end $$;

create table if not exists public.workout_set_logs (
  id                  uuid primary key default gen_random_uuid(),
  athlete_id          uuid not null references public.profiles(id) on delete cascade,
  -- NULL quando il coach elimina l'esercizio: lo storico dell'atleta resta.
  workout_exercise_id uuid,
  exercise_name       text not null,
  log_date            date not null default current_date,
  set_number          smallint not null check (set_number between 1 and 50),
  reps                smallint check (reps between 0 and 1000),
  load_kg             numeric(6,2) check (load_kg >= 0),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  created_by          uuid references auth.users(id) on delete set null,
  constraint workout_set_logs_not_empty check (reps is not null or load_kg is not null),
  constraint workout_set_logs_unique unique (workout_exercise_id, log_date, set_number),
  constraint workout_set_logs_exercise_fk foreign key (workout_exercise_id, athlete_id)
    references public.workout_exercises (id, athlete_id) on delete set null (workout_exercise_id)
);

create index if not exists idx_workout_set_logs_athlete_date on public.workout_set_logs (athlete_id, log_date desc);
create index if not exists idx_workout_set_logs_created_by on public.workout_set_logs (created_by);

drop trigger if exists trg_audit on public.workout_set_logs;
create trigger trg_audit before insert or update on public.workout_set_logs
  for each row execute function public.tg_audit();
drop trigger if exists trg_forbid_athlete_change on public.workout_set_logs;
create trigger trg_forbid_athlete_change before update on public.workout_set_logs
  for each row execute function public.tg_forbid_athlete_change();

revoke all on public.workout_set_logs from anon, public;
grant select, insert, update, delete on public.workout_set_logs to authenticated;
grant all on public.workout_set_logs to service_role;
alter table public.workout_set_logs enable row level security;

drop policy if exists workout_set_logs_select on public.workout_set_logs;
create policy workout_set_logs_select on public.workout_set_logs for select to authenticated
  using (athlete_id = (select auth.uid()) or athlete_id in (select public.my_athlete_ids()));
drop policy if exists workout_set_logs_insert on public.workout_set_logs;
create policy workout_set_logs_insert on public.workout_set_logs for insert to authenticated
  with check (athlete_id = (select auth.uid()));
drop policy if exists workout_set_logs_update on public.workout_set_logs;
create policy workout_set_logs_update on public.workout_set_logs for update to authenticated
  using (athlete_id = (select auth.uid())) with check (athlete_id = (select auth.uid()));
drop policy if exists workout_set_logs_delete on public.workout_set_logs;
create policy workout_set_logs_delete on public.workout_set_logs for delete to authenticated
  using (athlete_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- 2. Salvataggio atomico (SECURITY INVOKER: valgono le policy RLS del chiamante)
-- -----------------------------------------------------------------------------
-- Blocchi ed esercizi esistenti vengono AGGIORNATI, non ricreati: gli id devono
-- restare stabili perché workout_set_logs li referenzia.
create or replace function public.save_workout_plan(_athlete_id uuid, _plan jsonb)
returns uuid language plpgsql set search_path = ''
as $$
declare
  _id     uuid := nullif(_plan ->> 'id', '')::uuid;
  _block  record;
  _ex     record;
  _bid    uuid;
  _eid    uuid;
  _blocks uuid[] := '{}';
  _exs    uuid[] := '{}';
begin
  if _id is null then
    insert into public.workout_plans (athlete_id, title, description, start_date, end_date)
    values (_athlete_id, _plan ->> 'title', _plan ->> 'description',
            (_plan ->> 'start_date')::date, (_plan ->> 'end_date')::date)
    returning id into _id;
  else
    update public.workout_plans
       set title = _plan ->> 'title', description = _plan ->> 'description',
           start_date = (_plan ->> 'start_date')::date, end_date = (_plan ->> 'end_date')::date
     where id = _id and athlete_id = _athlete_id;
    if not found then
      raise exception 'workout plan not found or not editable' using errcode = '42501';
    end if;
  end if;

  for _block in
    select t.v, (t.n - 1)::int as pos
    from jsonb_array_elements(coalesce(_plan -> 'blocks', '[]'::jsonb)) with ordinality as t(v, n)
  loop
    _bid := coalesce(nullif(_block.v ->> 'id', '')::uuid, gen_random_uuid());
    insert into public.workout_blocks as b (id, plan_id, athlete_id, position, title, notes)
    values (_bid, _id, _athlete_id, _block.pos, _block.v ->> 'title', _block.v ->> 'notes')
    on conflict (id) do update
      set position = excluded.position, title = excluded.title, notes = excluded.notes
      where b.plan_id = excluded.plan_id;
    if not found then
      raise exception 'block does not belong to this plan' using errcode = '42501';
    end if;
    _blocks := _blocks || _bid;

    for _ex in
      select t.v, (t.n - 1)::int as pos
      from jsonb_array_elements(coalesce(_block.v -> 'exercises', '[]'::jsonb)) with ordinality as t(v, n)
    loop
      _eid := coalesce(nullif(_ex.v ->> 'id', '')::uuid, gen_random_uuid());
      insert into public.workout_exercises as e
        (id, block_id, athlete_id, position, exercise_name, sets, reps, load_kg, rest_seconds, rpe, notes)
      values (_eid, _bid, _athlete_id, _ex.pos, _ex.v ->> 'exercise_name', (_ex.v ->> 'sets')::smallint,
              _ex.v ->> 'reps', (_ex.v ->> 'load_kg')::numeric, (_ex.v ->> 'rest_seconds')::int,
              (_ex.v ->> 'rpe')::numeric, _ex.v ->> 'notes')
      on conflict (id) do update
        set position = excluded.position, exercise_name = excluded.exercise_name, sets = excluded.sets,
            reps = excluded.reps, load_kg = excluded.load_kg, rest_seconds = excluded.rest_seconds,
            rpe = excluded.rpe, notes = excluded.notes
        where e.block_id = excluded.block_id;
      if not found then
        raise exception 'exercise does not belong to this block' using errcode = '42501';
      end if;
      _exs := _exs || _eid;
    end loop;
  end loop;

  delete from public.workout_exercises e
   using public.workout_blocks b
   where b.id = e.block_id and b.plan_id = _id and e.id <> all (_exs);
  delete from public.workout_blocks where plan_id = _id and id <> all (_blocks);
  return _id;
end $$;

-- Nessuna tabella referenzia nutrition_meals: i pasti si possono ricreare.
create or replace function public.save_nutrition_plan(_athlete_id uuid, _plan jsonb)
returns uuid language plpgsql set search_path = ''
as $$
declare
  _id uuid := nullif(_plan ->> 'id', '')::uuid;
begin
  if _id is null then
    insert into public.nutrition_plans
      (athlete_id, title, description, start_date, end_date, kcal_target, protein_g, carbs_g, fat_g)
    values (_athlete_id, _plan ->> 'title', _plan ->> 'description',
            (_plan ->> 'start_date')::date, (_plan ->> 'end_date')::date, (_plan ->> 'kcal_target')::int,
            (_plan ->> 'protein_g')::numeric, (_plan ->> 'carbs_g')::numeric, (_plan ->> 'fat_g')::numeric)
    returning id into _id;
  else
    update public.nutrition_plans
       set title = _plan ->> 'title', description = _plan ->> 'description',
           start_date = (_plan ->> 'start_date')::date, end_date = (_plan ->> 'end_date')::date,
           kcal_target = (_plan ->> 'kcal_target')::int, protein_g = (_plan ->> 'protein_g')::numeric,
           carbs_g = (_plan ->> 'carbs_g')::numeric, fat_g = (_plan ->> 'fat_g')::numeric
     where id = _id and athlete_id = _athlete_id;
    if not found then
      raise exception 'nutrition plan not found or not editable' using errcode = '42501';
    end if;
    delete from public.nutrition_meals where plan_id = _id;
  end if;

  insert into public.nutrition_meals
    (plan_id, athlete_id, position, day_of_week, meal_type, name, description, notes, kcal, protein_g, carbs_g, fat_g)
  select _id, _athlete_id, (t.n - 1)::int, (t.v ->> 'day_of_week')::smallint,
         coalesce(t.v ->> 'meal_type', 'other')::public.meal_type, t.v ->> 'name', t.v ->> 'description', t.v ->> 'notes',
         (t.v ->> 'kcal')::int, (t.v ->> 'protein_g')::numeric, (t.v ->> 'carbs_g')::numeric, (t.v ->> 'fat_g')::numeric
  from jsonb_array_elements(coalesce(_plan -> 'meals', '[]'::jsonb)) with ordinality as t(v, n);
  return _id;
end $$;

revoke execute on function public.save_workout_plan(uuid, jsonb), public.save_nutrition_plan(uuid, jsonb) from public, anon;
grant  execute on function public.save_workout_plan(uuid, jsonb), public.save_nutrition_plan(uuid, jsonb) to authenticated;

-- Un solo piano alimentare attivo per atleta: attivarne uno archivia gli altri.
create or replace function public.tg_single_active_nutrition_plan()
returns trigger language plpgsql set search_path = ''
as $$
begin
  update public.nutrition_plans set status = 'archived'
   where athlete_id = new.athlete_id and status = 'active' and id <> new.id;
  return null;
end $$;
revoke execute on function public.tg_single_active_nutrition_plan() from public, anon, authenticated;

drop trigger if exists trg_single_active on public.nutrition_plans;
create trigger trg_single_active
  after insert or update of status on public.nutrition_plans
  for each row when (new.status = 'active')
  execute function public.tg_single_active_nutrition_plan();

-- -----------------------------------------------------------------------------
-- 3. Inviti in attesa riconoscibili
-- -----------------------------------------------------------------------------
-- Finché l'atleta non accetta, il professionista non ne vede il profilo. Salviamo
-- l'email che il professionista stesso ha digitato: non rivela nulla di nuovo.
alter table public.athlete_assignments add column if not exists invited_email text;

-- I client aggiornano solo lo stato; tutto il resto è scritto dalle funzioni.
revoke update on public.athlete_assignments from authenticated;
grant update (status) on public.athlete_assignments to authenticated;

create or replace function public.invite_athlete(_email text, _type public.assignment_type)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _uid     uuid := (select auth.uid());
  _mail    text := lower(btrim(_email));
  _needed  public.app_role;
  _athlete uuid;
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  if _type is null then
    raise exception 'assignment type is required' using errcode = '22023';
  end if;

  _needed := case _type when 'coaching' then 'coach'::public.app_role
                        else 'nutrizionista'::public.app_role end;
  if not exists (select 1 from public.user_roles where user_id = _uid and role = _needed) then
    raise exception 'role % required to invite for %', _needed, _type using errcode = '42501';
  end if;

  if _mail is null or length(_mail) > 320 or _mail !~ '^[^[:space:]@]+@[^[:space:]@]+$' then
    raise exception 'invalid email' using errcode = '22023';
  end if;

  -- Invitare se stessi non ha senso: nessun errore, nessuna riga.
  if exists (select 1 from auth.users where id = _uid and lower(email) = _mail) then
    return;
  end if;

  select u.id into _athlete
  from auth.users u
  join public.user_roles ur on ur.user_id = u.id and ur.role = 'atleta'
  where u.email = _mail
  limit 1;

  if _athlete is not null then
    -- Un rapporto rifiutato/chiuso ('ended') NON viene riaperto: lo fa solo l'admin.
    insert into public.athlete_assignments (athlete_id, professional_id, assignment_type, status, invited_email)
    values (_athlete, _uid, _type, 'pending', _mail)
    on conflict (athlete_id, professional_id, assignment_type) do nothing;
  else
    -- Re-invitare la stessa email rinnova la scadenza.
    insert into public.assignment_invitations (email, professional_id, assignment_type)
    values (_mail, _uid, _type)
    on conflict (email, professional_id, assignment_type)
      do update set expires_at = excluded.expires_at;
  end if;
end $$;

create or replace function public.tg_claim_invitations()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  _mail text;
begin
  select lower(u.email) into _mail from auth.users u where u.id = new.user_id;
  if _mail is null then
    return null;
  end if;

  -- Il join sul ruolo è essenziale: tg_validate_assignment solleva un errore se il
  -- professionista non ha più il ruolo, e qui bloccherebbe la registrazione.
  insert into public.athlete_assignments (athlete_id, professional_id, assignment_type, status, invited_email)
  select new.user_id, i.professional_id, i.assignment_type, 'pending', i.email
  from public.assignment_invitations i
  join public.user_roles ur
    on ur.user_id = i.professional_id
   and ur.role = case i.assignment_type
                   when 'coaching' then 'coach'::public.app_role
                   else 'nutrizionista'::public.app_role
                 end
  where i.email = _mail
    and i.expires_at > now()
    and i.professional_id <> new.user_id
  on conflict (athlete_id, professional_id, assignment_type) do nothing;

  delete from public.assignment_invitations where email = _mail;
  return null;
end $$;
