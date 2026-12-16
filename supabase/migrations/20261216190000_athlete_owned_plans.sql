-- =============================================================================
-- Movera Pro Coach - Schede e piani alimentari creati dall'atleta.
-- Richiede: 20261216120000, 20261216140000, 20261216160000. Idempotente.
--
-- Ogni piano ha un proprietario (`owner`) deciso dal database e immutabile:
--   professional : lo scrive il professionista con assegnamento attivo del tipo giusto;
--   athlete      : lo scrive solo l'atleta.
-- L'altra parte legge, ma non vede le bozze.
-- =============================================================================

do $$ begin
  create type public.plan_owner as enum ('professional', 'athlete');
exception when duplicate_object then null; end $$;

alter table public.workout_plans   add column if not exists owner public.plan_owner not null default 'professional';
alter table public.nutrition_plans add column if not exists owner public.plan_owner not null default 'professional';

-- -----------------------------------------------------------------------------
-- 1. Proprietario: dedotto da chi inserisce, mai dal valore inviato dal client
-- -----------------------------------------------------------------------------
create or replace function public.tg_plan_owner()
returns trigger language plpgsql set search_path = ''
as $$
declare
  _uid uuid := (select auth.uid());
begin
  if tg_op = 'UPDATE' then
    new.owner := old.owner;
  elsif _uid is not null then -- il backend (auth.uid() NULL) lo indica da sé
    new.owner := case when _uid = new.athlete_id then 'athlete'::public.plan_owner
                      else 'professional'::public.plan_owner end;
  end if;
  return new;
end $$;

drop trigger if exists trg_plan_owner on public.workout_plans;
create trigger trg_plan_owner before insert or update on public.workout_plans
  for each row execute function public.tg_plan_owner();
drop trigger if exists trg_plan_owner on public.nutrition_plans;
create trigger trg_plan_owner before insert or update on public.nutrition_plans
  for each row execute function public.tg_plan_owner();

-- -----------------------------------------------------------------------------
-- 2. Un solo piano alimentare attivo, chiunque l'abbia scritto
-- -----------------------------------------------------------------------------
-- SECURITY DEFINER: chi attiva un piano deve poter archiviare anche quello dell'altra
-- parte, che le policy non gli lasciano modificare.
create or replace function public.tg_single_active_nutrition_plan()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.nutrition_plans set status = 'archived'
   where athlete_id = new.athlete_id and status = 'active' and id <> new.id;
  return null;
end $$;

-- Per lo stesso motivo l'atleta seguito da un nutrizionista non attiva un piano
-- proprio: archivierebbe quello del professionista.
create or replace function public.tg_guard_athlete_nutrition_plan()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) = new.athlete_id
     and (tg_op = 'INSERT' or old.status <> 'active')
     and exists (select 1 from public.athlete_assignments
                 where athlete_id = new.athlete_id and assignment_type = 'nutrition' and status = 'active') then
    raise exception 'an athlete followed by a nutritionist cannot activate a personal plan'
      using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_athlete_plan on public.nutrition_plans;
create trigger trg_guard_athlete_plan before insert or update of status on public.nutrition_plans
  for each row when (new.status = 'active')
  execute function public.tg_guard_athlete_nutrition_plan();

revoke execute on function public.tg_plan_owner(), public.tg_single_active_nutrition_plan(),
  public.tg_guard_athlete_nutrition_plan() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Policy
-- -----------------------------------------------------------------------------
-- Piani: le bozze le vede solo chi le scrive.
do $$
declare
  r record;
  _write text;
begin
  for r in select * from (values ('workout_plans', 'coaching'), ('nutrition_plans', 'nutrition')) as v(t, ty) loop
    _write := format($p$((owner = 'athlete' and athlete_id = (select auth.uid()))
      or (owner = 'professional' and athlete_id in (select public.my_athlete_ids(%L))))$p$, r.ty);

    execute format('drop policy if exists %I on public.%I', r.t || '_select', r.t);
    execute format($p$create policy %I on public.%I for select to authenticated using (
      (athlete_id = (select auth.uid()) and (owner = 'athlete' or status <> 'draft'))
      or (athlete_id in (select public.my_athlete_ids()) and (owner = 'professional' or status <> 'draft')))$p$,
      r.t || '_select', r.t);

    execute format('drop policy if exists %I on public.%I', r.t || '_insert', r.t);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)',
      r.t || '_insert', r.t, _write);
    execute format('drop policy if exists %I on public.%I', r.t || '_update', r.t);
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)',
      r.t || '_update', r.t, _write, _write);
    execute format('drop policy if exists %I on public.%I', r.t || '_delete', r.t);
    execute format('create policy %I on public.%I for delete to authenticated using (%s)',
      r.t || '_delete', r.t, _write);
  end loop;
end $$;

-- Figli: seguono il piano. La subquery sul padre è soggetta alle sue policy, quindi
-- "esiste" significa "è visibile a chi legge".
do $$
declare
  r record;
  _read  text;
  _write text;
begin
  for r in select * from (values
      ('workout_blocks',    'coaching',  'public.workout_plans p where p.id = plan_id'),
      ('workout_exercises', 'coaching',
        'public.workout_blocks b join public.workout_plans p on p.id = b.plan_id where b.id = block_id'),
      ('nutrition_meals',   'nutrition', 'public.nutrition_plans p where p.id = plan_id')
    ) as v(t, ty, parent)
  loop
    _read := format($p$((athlete_id = (select auth.uid()) or athlete_id in (select public.my_athlete_ids()))
      and exists (select 1 from %s))$p$, r.parent);
    _write := format($p$((athlete_id = (select auth.uid()) and exists (select 1 from %s and p.owner = 'athlete'))
      or (athlete_id in (select public.my_athlete_ids(%L)) and exists (select 1 from %s and p.owner = 'professional')))$p$,
      r.parent, r.ty, r.parent);

    execute format('drop policy if exists %I on public.%I', r.t || '_select', r.t);
    execute format('create policy %I on public.%I for select to authenticated using (%s)',
      r.t || '_select', r.t, _read);
    execute format('drop policy if exists %I on public.%I', r.t || '_insert', r.t);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)',
      r.t || '_insert', r.t, _write);
    execute format('drop policy if exists %I on public.%I', r.t || '_update', r.t);
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)',
      r.t || '_update', r.t, _write, _write);
    execute format('drop policy if exists %I on public.%I', r.t || '_delete', r.t);
    execute format('create policy %I on public.%I for delete to authenticated using (%s)',
      r.t || '_delete', r.t, _write);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 4. Piani lasciati attivi da un professionista che non segue più l'atleta
-- -----------------------------------------------------------------------------
create or replace function public.archive_former_plan(p_type public.assignment_type, p_plan_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _uid uuid := (select auth.uid());
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_type is null or p_plan_id is null then
    raise exception 'type and plan are required' using errcode = '22023';
  end if;
  if exists (select 1 from public.athlete_assignments
             where athlete_id = _uid and assignment_type = p_type and status = 'active') then
    raise exception 'the plan is managed by an active professional' using errcode = '42501';
  end if;

  if p_type = 'coaching' then
    update public.workout_plans set status = 'archived'
     where id = p_plan_id and athlete_id = _uid and owner = 'professional' and status = 'active';
  else
    update public.nutrition_plans set status = 'archived'
     where id = p_plan_id and athlete_id = _uid and owner = 'professional' and status = 'active';
  end if;
  if not found then
    raise exception 'plan not found' using errcode = '42501';
  end if;
end $$;

revoke execute on function public.archive_former_plan(public.assignment_type, uuid) from public, anon;
grant  execute on function public.archive_former_plan(public.assignment_type, uuid) to authenticated;
