-- =============================================================================
-- Movera Pro Coach - Multi-role architecture (athlete / coach / nutritionist)
-- =============================================================================
-- Migration idempotente, costruita SOPRA lo schema esistente del repo:
--   * public.app_role esiste già: 'admin','coach','user','atleta','nutrizionista'
--     (i valori italiani sono usati dal frontend: NON vengono rinominati).
--     Mapping spec -> enum:  athlete = 'atleta', nutritionist = 'nutrizionista'.
--   * public.profiles, public.user_roles, public.has_role(uuid, app_role),
--     public.set_updated_at() e il trigger on_auth_user_created esistono già.
--   * Le tabelle legacy (athletes, athlete_daily_logs, custom_exercises) NON
--     vengono toccate: coesistono finché non migri i dati al nuovo modello.
--
-- Matrice permessi (tutta applicata via RLS):
--   atleta         : CRUD su profilo/check-in/misure/diario propri;
--                    SELECT su proprie schede e piani alimentari.
--   coach attivo   : CRUD su workout_*, coaching_notes dell'atleta;
--                    SELECT su nutrition_plans/meals, food diary, check-in/misure condivisi.
--   nutrizionista  : CRUD su nutrition_*, anamnesi, note nutrizionali;
--                    SELECT su workout_*, check-in/misure condivisi.
--   admin          : gestisce ruoli e assegnamenti. NON legge dati sanitari
--                    (principio del minimo privilegio / GDPR art. 9).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. ENUM
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.assignment_type as enum ('coaching', 'nutrition');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.assignment_status as enum ('active', 'paused', 'ended');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.plan_status as enum ('draft', 'active', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.meal_type as enum
    ('breakfast', 'snack_am', 'lunch', 'snack_pm', 'dinner', 'pre_workout', 'post_workout', 'other');
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- 2. TABELLE
-- -----------------------------------------------------------------------------

-- 2.1 profiles / user_roles: esistono già, li estendiamo soltanto -------------
alter table public.profiles
  add column if not exists phone      text,
  add column if not exists birth_date date,
  add column if not exists height_cm  numeric(4,1);

do $$ begin
  alter table public.profiles
    add constraint profiles_height_cm_check check (height_cm is null or height_cm between 50 and 260);
exception when duplicate_object then null; end $$;

alter table public.user_roles
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists created_by uuid references auth.users(id) on delete set null;

-- 2.2 athlete_assignments: relazione N:M atleta <-> professionista ------------
create table if not exists public.athlete_assignments (
  id              uuid primary key default gen_random_uuid(),
  athlete_id      uuid not null references public.profiles(id) on delete cascade,
  professional_id uuid not null references public.profiles(id) on delete cascade,
  assignment_type public.assignment_type   not null,
  status          public.assignment_status not null default 'active',
  started_at      date not null default current_date,
  ended_at        date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid references auth.users(id) on delete set null,
  constraint athlete_assignments_unique unique (athlete_id, professional_id, assignment_type),
  constraint athlete_assignments_not_self check (athlete_id <> professional_id),
  constraint athlete_assignments_dates check (ended_at is null or ended_at >= started_at)
);

-- 2.3 Dati dell'atleta ---------------------------------------------------------
create table if not exists public.check_ins (
  id            uuid primary key default gen_random_uuid(),
  athlete_id    uuid not null references public.profiles(id) on delete cascade,
  checkin_date  date not null default current_date,
  weight_kg     numeric(5,2) check (weight_kg is null or weight_kg between 20 and 500),
  energy_level  smallint check (energy_level  between 1 and 10),
  sleep_hours   numeric(3,1) check (sleep_hours between 0 and 24),
  sleep_quality smallint check (sleep_quality between 1 and 10),
  stress_level  smallint check (stress_level  between 1 and 10),
  adherence_pct smallint check (adherence_pct between 0 and 100),
  notes         text,
  shared        boolean not null default true,   -- visibile ai professionisti assegnati
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid references auth.users(id) on delete set null,
  constraint check_ins_athlete_date_unique unique (athlete_id, checkin_date)
);

create table if not exists public.body_measurements (
  id             uuid primary key default gen_random_uuid(),
  athlete_id     uuid not null references public.profiles(id) on delete cascade,
  measured_at    date not null default current_date,
  weight_kg      numeric(5,2) check (weight_kg is null or weight_kg between 20 and 500),
  body_fat_pct   numeric(4,1) check (body_fat_pct between 1 and 80),
  muscle_mass_kg numeric(5,2) check (muscle_mass_kg > 0),
  chest_cm       numeric(5,1) check (chest_cm > 0),
  waist_cm       numeric(5,1) check (waist_cm > 0),
  hips_cm        numeric(5,1) check (hips_cm  > 0),
  arm_cm         numeric(5,1) check (arm_cm   > 0),
  thigh_cm       numeric(5,1) check (thigh_cm > 0),
  notes          text,
  shared         boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  created_by     uuid references auth.users(id) on delete set null
);

-- Diario personale: PRIVATO, mai visibile ai professionisti.
create table if not exists public.journal_entries (
  id         uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  entry_date date not null default current_date,
  title      text,
  content    text not null,
  mood       smallint check (mood between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

-- Diario alimentare: scritto dall'atleta, leggibile da coach e nutrizionista.
create table if not exists public.food_diary_entries (
  id          uuid primary key default gen_random_uuid(),
  athlete_id  uuid not null references public.profiles(id) on delete cascade,
  entry_date  date not null default current_date,
  meal_type   public.meal_type not null default 'other',
  description text not null,
  kcal        integer      check (kcal >= 0),
  protein_g   numeric(6,1) check (protein_g >= 0),
  carbs_g     numeric(6,1) check (carbs_g   >= 0),
  fat_g       numeric(6,1) check (fat_g     >= 0),
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references auth.users(id) on delete set null
);

-- 2.4 Allenamento (dominio del coach) -----------------------------------------
-- athlete_id è denormalizzato nei figli con FK composita: le policy RLS non
-- fanno join e l'atleta del figlio non può divergere da quello del padre.
create table if not exists public.workout_plans (
  id          uuid primary key default gen_random_uuid(),
  athlete_id  uuid not null references public.profiles(id) on delete cascade,
  title       text not null,
  description text,
  status      public.plan_status not null default 'draft',
  start_date  date,
  end_date    date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references auth.users(id) on delete set null,
  constraint workout_plans_id_athlete_unique unique (id, athlete_id),
  constraint workout_plans_dates check (end_date is null or start_date is null or end_date >= start_date)
);

create table if not exists public.workout_blocks (
  id         uuid primary key default gen_random_uuid(),
  plan_id    uuid not null,
  athlete_id uuid not null,
  position   integer not null default 0 check (position >= 0),
  title      text not null,
  notes      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  constraint workout_blocks_id_athlete_unique unique (id, athlete_id),
  constraint workout_blocks_plan_position_unique unique (plan_id, position) deferrable initially deferred,
  constraint workout_blocks_plan_fk foreign key (plan_id, athlete_id)
    references public.workout_plans (id, athlete_id) on delete cascade
);

create table if not exists public.workout_exercises (
  id            uuid primary key default gen_random_uuid(),
  block_id      uuid not null,
  athlete_id    uuid not null,
  position      integer not null default 0 check (position >= 0),
  exercise_name text not null,
  sets          smallint check (sets > 0),
  reps          text,                              -- es. '8-10', 'AMRAP'
  load_kg       numeric(6,2) check (load_kg >= 0),
  rest_seconds  integer check (rest_seconds >= 0),
  tempo         text,
  rpe           numeric(3,1) check (rpe between 1 and 10),
  video_url     text,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid references auth.users(id) on delete set null,
  constraint workout_exercises_block_position_unique unique (block_id, position) deferrable initially deferred,
  constraint workout_exercises_block_fk foreign key (block_id, athlete_id)
    references public.workout_blocks (id, athlete_id) on delete cascade
);

create table if not exists public.coaching_notes (
  id         uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  content    text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

-- 2.5 Nutrizione (dominio del nutrizionista) ----------------------------------
create table if not exists public.nutrition_plans (
  id          uuid primary key default gen_random_uuid(),
  athlete_id  uuid not null references public.profiles(id) on delete cascade,
  title       text not null,
  description text,
  status      public.plan_status not null default 'draft',
  start_date  date,
  end_date    date,
  kcal_target integer      check (kcal_target >= 0),
  protein_g   numeric(6,1) check (protein_g >= 0),
  carbs_g     numeric(6,1) check (carbs_g   >= 0),
  fat_g       numeric(6,1) check (fat_g     >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references auth.users(id) on delete set null,
  constraint nutrition_plans_id_athlete_unique unique (id, athlete_id),
  constraint nutrition_plans_dates check (end_date is null or start_date is null or end_date >= start_date)
);

create table if not exists public.nutrition_meals (
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null,
  athlete_id  uuid not null,
  day_of_week smallint check (day_of_week between 1 and 7),   -- NULL = ogni giorno
  meal_type   public.meal_type not null default 'other',
  position    integer not null default 0 check (position >= 0),
  name        text not null,
  description text,
  kcal        integer      check (kcal >= 0),
  protein_g   numeric(6,1) check (protein_g >= 0),
  carbs_g     numeric(6,1) check (carbs_g   >= 0),
  fat_g       numeric(6,1) check (fat_g     >= 0),
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references auth.users(id) on delete set null,
  constraint nutrition_meals_plan_fk foreign key (plan_id, athlete_id)
    references public.nutrition_plans (id, athlete_id) on delete cascade
);

create table if not exists public.nutrition_anamnesis (
  id                 uuid primary key default gen_random_uuid(),
  athlete_id         uuid not null references public.profiles(id) on delete cascade,
  recorded_at        date not null default current_date,
  allergies          text,
  intolerances       text,
  food_preferences   text,
  medical_conditions text,
  medications        text,
  supplements        text,
  notes              text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  created_by         uuid references auth.users(id) on delete set null
);

create table if not exists public.nutrition_notes (
  id         uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  content    text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

-- -----------------------------------------------------------------------------
-- 3. INDICI (FK + colonne usate dalle policy RLS)
-- -----------------------------------------------------------------------------
-- Lookup centrale di tutte le policy: "gli atleti attivi di questo professionista".
create index if not exists idx_assignments_pro_active
  on public.athlete_assignments (professional_id, assignment_type, athlete_id) where status = 'active';
create index if not exists idx_assignments_athlete_active
  on public.athlete_assignments (athlete_id, professional_id) where status = 'active';
create index if not exists idx_assignments_professional on public.athlete_assignments (professional_id);

create index if not exists idx_user_roles_role on public.user_roles (role, user_id);

create index if not exists idx_check_ins_athlete_date    on public.check_ins (athlete_id, checkin_date desc);
create index if not exists idx_body_meas_athlete_date    on public.body_measurements (athlete_id, measured_at desc);
create index if not exists idx_journal_athlete_date      on public.journal_entries (athlete_id, entry_date desc);
create index if not exists idx_food_diary_athlete_date   on public.food_diary_entries (athlete_id, entry_date desc);

create index if not exists idx_workout_plans_athlete     on public.workout_plans (athlete_id, status);
create index if not exists idx_workout_blocks_athlete    on public.workout_blocks (athlete_id);
create index if not exists idx_workout_exercises_athlete on public.workout_exercises (athlete_id);
create index if not exists idx_coaching_notes_athlete    on public.coaching_notes (athlete_id, created_at desc);

create index if not exists idx_nutrition_plans_athlete   on public.nutrition_plans (athlete_id, status);
create index if not exists idx_nutrition_meals_plan      on public.nutrition_meals (plan_id, athlete_id);
create index if not exists idx_nutrition_meals_athlete   on public.nutrition_meals (athlete_id);
create index if not exists idx_nutrition_anamnesis_ath   on public.nutrition_anamnesis (athlete_id, recorded_at desc);
create index if not exists idx_nutrition_notes_athlete   on public.nutrition_notes (athlete_id, created_at desc);

-- Indice su created_by (FK verso auth.users) per tutte le tabelle nuove.
do $$
declare t text;
begin
  foreach t in array array[
    'athlete_assignments','check_ins','body_measurements','journal_entries','food_diary_entries',
    'workout_plans','workout_blocks','workout_exercises','coaching_notes',
    'nutrition_plans','nutrition_meals','nutrition_anamnesis','nutrition_notes','user_roles'
  ] loop
    execute format('create index if not exists %I on public.%I (created_by)', 'idx_' || t || '_created_by', t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 4. FUNZIONI HELPER (SECURITY DEFINER, search_path vuoto, nessuna ricorsione RLS)
-- -----------------------------------------------------------------------------
-- Girano con i privilegi del proprietario (bypass RLS), quindi leggere
-- user_roles / athlete_assignments da dentro una policy NON innesca altre policy.

-- Admin? (riusa public.has_role già presente nel repo)
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select public.has_role((select auth.uid()), 'admin'::public.app_role) $$;

-- Atleti con assegnamento ATTIVO verso l'utente corrente.
--   _type = 'coaching'  -> solo atleti seguiti come coach
--   _type = 'nutrition' -> solo atleti seguiti come nutrizionista
--   _type = NULL        -> entrambi
-- Il ruolo viene ricontrollato a ogni query: se a un coach viene tolto il ruolo,
-- perde subito l'accesso anche se l'assegnamento è rimasto 'active'.
-- Ritorna un SET: nelle policy si usa  athlete_id IN (SELECT public.my_athlete_ids(...))
-- che il planner valuta UNA volta per statement (initPlan), non per riga.
create or replace function public.my_athlete_ids(_type public.assignment_type default null)
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select aa.athlete_id
  from public.athlete_assignments aa
  where aa.professional_id = (select auth.uid())
    and aa.status = 'active'
    and (_type is null or aa.assignment_type = _type)
    and exists (
      select 1 from public.user_roles ur
      where ur.user_id = aa.professional_id
        and ur.role = case aa.assignment_type
                        when 'coaching' then 'coach'::public.app_role
                        else 'nutrizionista'::public.app_role
                      end
    )
$$;

-- Professionisti con assegnamento attivo verso l'atleta corrente (per vederne il profilo).
create or replace function public.my_professional_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select aa.professional_id
  from public.athlete_assignments aa
  where aa.athlete_id = (select auth.uid()) and aa.status = 'active'
$$;

-- Variante booleana, comoda da chiamare via supabase.rpc() o dal server.
create or replace function public.is_active_professional_for(_athlete_id uuid, _type public.assignment_type default null)
returns boolean language sql stable security definer set search_path = ''
as $$ select _athlete_id in (select public.my_athlete_ids(_type)) $$;

-- -----------------------------------------------------------------------------
-- 5. TRIGGER
-- -----------------------------------------------------------------------------

-- 5.1 Audit: updated_at sempre aggiornato; created_by forzato a auth.uid() in
--     INSERT (il client non può falsificarlo) e immutabile in UPDATE.
create or replace function public.tg_audit()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if (select auth.uid()) is not null then
      new.created_by := (select auth.uid());
    end if;
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- 5.2 L'atleta proprietario di un record non può essere cambiato dopo l'INSERT
--     (impedisce di "spostare" schede/note verso un altro atleta).
create or replace function public.tg_forbid_athlete_change()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.athlete_id is distinct from old.athlete_id then
    raise exception 'athlete_id is immutable on %.%', tg_table_schema, tg_table_name
      using errcode = '42501';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'athlete_assignments','check_ins','body_measurements','journal_entries','food_diary_entries',
    'workout_plans','workout_blocks','workout_exercises','coaching_notes',
    'nutrition_plans','nutrition_meals','nutrition_anamnesis','nutrition_notes','user_roles'
  ] loop
    execute format('drop trigger if exists trg_audit on public.%I', t);
    execute format('create trigger trg_audit before insert or update on public.%I
                    for each row execute function public.tg_audit()', t);
  end loop;

  foreach t in array array[
    'check_ins','body_measurements','journal_entries','food_diary_entries',
    'workout_plans','workout_blocks','workout_exercises','coaching_notes',
    'nutrition_plans','nutrition_meals','nutrition_anamnesis','nutrition_notes'
  ] loop
    execute format('drop trigger if exists trg_forbid_athlete_change on public.%I', t);
    execute format('create trigger trg_forbid_athlete_change before update on public.%I
                    for each row execute function public.tg_forbid_athlete_change()', t);
  end loop;
end $$;

-- 5.3 Coerenza degli assegnamenti:
--     - atleta con ruolo 'atleta'; coach con ruolo 'coach'; nutrizionista con 'nutrizionista'
--     - atleta/professionista/tipo immutabili (per cambiare si crea una nuova riga)
--     - 'ended' è terminale (solo admin può riaprire); ended_at gestito in automatico
create or replace function public.tg_validate_assignment()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  _needed public.app_role;
  _check  boolean;
begin
  if tg_op = 'UPDATE' then
    if new.athlete_id <> old.athlete_id
       or new.professional_id <> old.professional_id
       or new.assignment_type <> old.assignment_type then
      raise exception 'athlete_id, professional_id and assignment_type are immutable'
        using errcode = '42501';
    end if;
    if old.status = 'ended' and new.status <> 'ended'
       and (select auth.uid()) is not null and not public.is_admin() then
      raise exception 'an ended assignment can only be reopened by an admin'
        using errcode = '42501';
    end if;
  end if;

  _check := (tg_op = 'INSERT');
  if tg_op = 'UPDATE' then
    _check := (new.status = 'active' and old.status <> 'active');
  end if;

  if _check then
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

drop trigger if exists trg_validate_assignment on public.athlete_assignments;
create trigger trg_validate_assignment
  before insert or update on public.athlete_assignments
  for each row execute function public.tg_validate_assignment();

-- 5.4 Registrazione: crea profilo + ruolo iniziale (sostituisce la versione
--     precedente, stesso comportamento; ON CONFLICT lo rende rieseguibile e il
--     fallback per registrazioni senza ruolo valido diventa 'atleta').
--     I ruoli 'admin'/'user' NON sono mai assegnabili dai metadati di signup.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  _meta_role text := new.raw_user_meta_data ->> 'role';
  _role      public.app_role;
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture', '')
  )
  on conflict (id) do nothing;

  _role := case when _meta_role in ('coach', 'atleta', 'nutrizionista')
                then _meta_role::public.app_role
                else 'atleta'::public.app_role end;

  insert into public.user_roles (user_id, role) values (new.id, _role)
  on conflict (user_id, role) do nothing;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 6. PRIVILEGI
-- -----------------------------------------------------------------------------
revoke execute on function public.tg_audit(), public.tg_forbid_athlete_change(),
  public.tg_validate_assignment(), public.handle_new_user() from public, anon, authenticated;

revoke execute on function public.is_admin(), public.my_athlete_ids(public.assignment_type),
  public.my_professional_ids(), public.is_active_professional_for(uuid, public.assignment_type)
  from public, anon;
grant execute on function public.is_admin(), public.my_athlete_ids(public.assignment_type),
  public.my_professional_ids(), public.is_active_professional_for(uuid, public.assignment_type)
  to authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'athlete_assignments','check_ins','body_measurements','journal_entries','food_diary_entries',
    'workout_plans','workout_blocks','workout_exercises','coaching_notes',
    'nutrition_plans','nutrition_meals','nutrition_anamnesis','nutrition_notes'
  ] loop
    execute format('revoke all on public.%I from anon, public', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 7. POLICY RLS
-- -----------------------------------------------------------------------------
-- Nota: nelle policy auth.uid() è sempre scritto (select auth.uid()) così viene
-- valutato una volta sola per statement.

-- 7.1 profiles (policy esistenti: self select/insert/update + admin select) ------
-- Aggiungiamo la visibilità tra atleta e professionisti collegati.
drop policy if exists profiles_select_linked on public.profiles;
create policy profiles_select_linked on public.profiles for select to authenticated
  using (
    id in (select public.my_athlete_ids())       -- il professionista vede i suoi atleti
    or id in (select public.my_professional_ids()) -- l'atleta vede i suoi professionisti
  );

-- Il profilo esistente "Users can update own profile" non ha WITH CHECK: lo rimpiazziamo.
drop policy if exists "Users can update own profile" on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- 7.2 user_roles: policy già presenti dalla migrazione 20260804132435
--     (self select; admin select/insert/update/delete). Un utente non può
--     assegnarsi ruoli dopo la registrazione.

-- 7.3 athlete_assignments --------------------------------------------------------
drop policy if exists assignments_select on public.athlete_assignments;
create policy assignments_select on public.athlete_assignments for select to authenticated
  using (athlete_id = (select auth.uid()) or professional_id = (select auth.uid()) or public.is_admin());

drop policy if exists assignments_insert on public.athlete_assignments;
create policy assignments_insert on public.athlete_assignments for insert to authenticated
  with check (public.is_admin());

-- Atleta e professionista possono mettere in pausa / chiudere la relazione,
-- ma non riattivarla né crearla: solo l'admin.
drop policy if exists assignments_update on public.athlete_assignments;
create policy assignments_update on public.athlete_assignments for update to authenticated
  using (public.is_admin() or athlete_id = (select auth.uid()) or professional_id = (select auth.uid()))
  with check (
    public.is_admin()
    or ((athlete_id = (select auth.uid()) or professional_id = (select auth.uid()))
        and status in ('paused', 'ended'))
  );

drop policy if exists assignments_delete on public.athlete_assignments;
create policy assignments_delete on public.athlete_assignments for delete to authenticated
  using (public.is_admin());

-- 7.4 check_ins e body_measurements: atleta CRUD; professionisti SELECT se shared --
drop policy if exists check_ins_select on public.check_ins;
create policy check_ins_select on public.check_ins for select to authenticated
  using (athlete_id = (select auth.uid())
         or (shared and athlete_id in (select public.my_athlete_ids())));
drop policy if exists check_ins_insert on public.check_ins;
create policy check_ins_insert on public.check_ins for insert to authenticated
  with check (athlete_id = (select auth.uid()));
drop policy if exists check_ins_update on public.check_ins;
create policy check_ins_update on public.check_ins for update to authenticated
  using (athlete_id = (select auth.uid())) with check (athlete_id = (select auth.uid()));
drop policy if exists check_ins_delete on public.check_ins;
create policy check_ins_delete on public.check_ins for delete to authenticated
  using (athlete_id = (select auth.uid()));

drop policy if exists body_meas_select on public.body_measurements;
create policy body_meas_select on public.body_measurements for select to authenticated
  using (athlete_id = (select auth.uid())
         or (shared and athlete_id in (select public.my_athlete_ids())));
drop policy if exists body_meas_insert on public.body_measurements;
create policy body_meas_insert on public.body_measurements for insert to authenticated
  with check (athlete_id = (select auth.uid()));
drop policy if exists body_meas_update on public.body_measurements;
create policy body_meas_update on public.body_measurements for update to authenticated
  using (athlete_id = (select auth.uid())) with check (athlete_id = (select auth.uid()));
drop policy if exists body_meas_delete on public.body_measurements;
create policy body_meas_delete on public.body_measurements for delete to authenticated
  using (athlete_id = (select auth.uid()));

-- 7.5 journal_entries: solo l'atleta (nessun professionista, nessun admin) -------
drop policy if exists journal_select on public.journal_entries;
create policy journal_select on public.journal_entries for select to authenticated
  using (athlete_id = (select auth.uid()));
drop policy if exists journal_insert on public.journal_entries;
create policy journal_insert on public.journal_entries for insert to authenticated
  with check (athlete_id = (select auth.uid()));
drop policy if exists journal_update on public.journal_entries;
create policy journal_update on public.journal_entries for update to authenticated
  using (athlete_id = (select auth.uid())) with check (athlete_id = (select auth.uid()));
drop policy if exists journal_delete on public.journal_entries;
create policy journal_delete on public.journal_entries for delete to authenticated
  using (athlete_id = (select auth.uid()));

-- 7.6 food_diary_entries: atleta CRUD; coach e nutrizionista attivi SELECT ---------
drop policy if exists food_diary_select on public.food_diary_entries;
create policy food_diary_select on public.food_diary_entries for select to authenticated
  using (athlete_id = (select auth.uid()) or athlete_id in (select public.my_athlete_ids()));
drop policy if exists food_diary_insert on public.food_diary_entries;
create policy food_diary_insert on public.food_diary_entries for insert to authenticated
  with check (athlete_id = (select auth.uid()));
drop policy if exists food_diary_update on public.food_diary_entries;
create policy food_diary_update on public.food_diary_entries for update to authenticated
  using (athlete_id = (select auth.uid())) with check (athlete_id = (select auth.uid()));
drop policy if exists food_diary_delete on public.food_diary_entries;
create policy food_diary_delete on public.food_diary_entries for delete to authenticated
  using (athlete_id = (select auth.uid()));

-- 7.7 Allenamento: workout_plans / workout_blocks / workout_exercises ---------------
--     SELECT: atleta (proprie) + coach attivo + nutrizionista attivo
--     CRUD  : solo coach con assegnamento 'coaching' attivo
do $$
declare t text;
begin
  foreach t in array array['workout_plans', 'workout_blocks', 'workout_exercises'] loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format($p$create policy %I on public.%I for select to authenticated
      using (athlete_id = (select auth.uid()) or athlete_id in (select public.my_athlete_ids()))$p$,
      t || '_select', t);

    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format($p$create policy %I on public.%I for insert to authenticated
      with check (athlete_id in (select public.my_athlete_ids('coaching')))$p$,
      t || '_insert', t);

    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format($p$create policy %I on public.%I for update to authenticated
      using (athlete_id in (select public.my_athlete_ids('coaching')))
      with check (athlete_id in (select public.my_athlete_ids('coaching')))$p$,
      t || '_update', t);

    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format($p$create policy %I on public.%I for delete to authenticated
      using (athlete_id in (select public.my_athlete_ids('coaching')))$p$,
      t || '_delete', t);
  end loop;
end $$;

-- 7.8 Nutrizione: nutrition_plans / nutrition_meals -----------------------------------
--     SELECT: atleta (proprie) + coach attivo + nutrizionista attivo
--     CRUD  : solo nutrizionista con assegnamento 'nutrition' attivo
do $$
declare t text;
begin
  foreach t in array array['nutrition_plans', 'nutrition_meals'] loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format($p$create policy %I on public.%I for select to authenticated
      using (athlete_id = (select auth.uid()) or athlete_id in (select public.my_athlete_ids()))$p$,
      t || '_select', t);

    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format($p$create policy %I on public.%I for insert to authenticated
      with check (athlete_id in (select public.my_athlete_ids('nutrition')))$p$,
      t || '_insert', t);

    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format($p$create policy %I on public.%I for update to authenticated
      using (athlete_id in (select public.my_athlete_ids('nutrition')))
      with check (athlete_id in (select public.my_athlete_ids('nutrition')))$p$,
      t || '_update', t);

    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format($p$create policy %I on public.%I for delete to authenticated
      using (athlete_id in (select public.my_athlete_ids('nutrition')))$p$,
      t || '_delete', t);
  end loop;
end $$;

-- 7.9 Dati riservati al professionista che li scrive -------------------------------------
--     coaching_notes                   -> solo coach attivi
--     nutrition_anamnesis / _notes     -> solo nutrizionisti attivi
--     (l'atleta e l'altro professionista NON li leggono; vedi note di design)
do $$
declare
  r record;
begin
  for r in select * from (values
      ('coaching_notes',      'coaching'),
      ('nutrition_anamnesis', 'nutrition'),
      ('nutrition_notes',     'nutrition')
    ) as v(t, ty)
  loop
    execute format('drop policy if exists %I on public.%I', r.t || '_select', r.t);
    execute format($p$create policy %I on public.%I for select to authenticated
      using (athlete_id in (select public.my_athlete_ids(%L)))$p$, r.t || '_select', r.t, r.ty);

    execute format('drop policy if exists %I on public.%I', r.t || '_insert', r.t);
    execute format($p$create policy %I on public.%I for insert to authenticated
      with check (athlete_id in (select public.my_athlete_ids(%L)))$p$, r.t || '_insert', r.t, r.ty);

    execute format('drop policy if exists %I on public.%I', r.t || '_update', r.t);
    execute format($p$create policy %I on public.%I for update to authenticated
      using (athlete_id in (select public.my_athlete_ids(%L)))
      with check (athlete_id in (select public.my_athlete_ids(%L)))$p$, r.t || '_update', r.t, r.ty, r.ty);

    execute format('drop policy if exists %I on public.%I', r.t || '_delete', r.t);
    execute format($p$create policy %I on public.%I for delete to authenticated
      using (athlete_id in (select public.my_athlete_ids(%L)))$p$, r.t || '_delete', r.t, r.ty);
  end loop;
end $$;
