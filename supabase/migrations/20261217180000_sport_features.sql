-- =============================================================================
-- Movera Pro Coach - Funzioni per sport: test e primati, sedute e gare.
-- Richiede: 20261217170000. Idempotente.
--
-- Quali test ha ogni sport, con unità e intervalli, lo decide l'app (src/lib/sportTests.ts
-- e src/lib/sports.ts): per aggiungerne uno non serve una migrazione.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Test: li registrano l'atleta e il coach che lo segue. Non si modificano: si
--    elimina e si riscrive.
-- -----------------------------------------------------------------------------
create table if not exists public.performance_tests (
  id         uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles (id) on delete cascade,
  test       text not null check (test ~ '^[a-z0-9-]{2,40}$'),
  test_date  date not null default current_date,
  value      numeric(10, 2) not null check (value between -1000 and 1000000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_performance_tests_athlete on public.performance_tests (athlete_id, test, test_date);
create index if not exists idx_performance_tests_created_by on public.performance_tests (created_by);

-- -----------------------------------------------------------------------------
-- 2. Sedute e gare: le registra solo l'atleta.
-- -----------------------------------------------------------------------------
create table if not exists public.sport_sessions (
  id           uuid primary key default gen_random_uuid(),
  athlete_id   uuid not null references public.profiles (id) on delete cascade,
  sport        text not null references public.sports (id),
  session_date date not null default current_date,
  is_match     boolean not null default false,
  duration_min smallint not null check (duration_min between 1 and 1440),
  rpe          smallint not null check (rpe between 1 and 10),
  distance_m   integer check (distance_m between 1 and 1000000),
  notes        text check (char_length(notes) <= 1000),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists idx_sport_sessions_athlete on public.sport_sessions (athlete_id, session_date desc);
create index if not exists idx_sport_sessions_sport on public.sport_sessions (sport);
create index if not exists idx_sport_sessions_created_by on public.sport_sessions (created_by);

-- -----------------------------------------------------------------------------
-- 3. Permessi
-- -----------------------------------------------------------------------------
do $$
declare
  _t       text;
  _consent text := 'athlete_id is distinct from (select auth.uid()) or (select public.i_have_health_consent())';
begin
  foreach _t in array array['performance_tests', 'sport_sessions'] loop
    execute format('drop trigger if exists trg_audit on public.%I', _t);
    execute format('create trigger trg_audit before insert or update on public.%I for each row execute function public.tg_audit()', _t);
    execute format('drop trigger if exists trg_forbid_athlete_change on public.%I', _t);
    execute format('create trigger trg_forbid_athlete_change before update on public.%I for each row execute function public.tg_forbid_athlete_change()', _t);

    execute format('revoke all on public.%I from public, anon, authenticated', _t);
    execute format('grant all on public.%I to service_role', _t);
    execute format('alter table public.%I enable row level security', _t);

    execute format('drop policy if exists %I on public.%I', _t || '_select', _t);
    execute format('create policy %I on public.%I for select to authenticated
                    using (athlete_id = (select auth.uid()) or athlete_id in (select public.my_athlete_ids()))', _t || '_select', _t);

    -- Come per gli altri dati sanitari: senza consenso l'atleta non ne inserisce.
    execute format('drop policy if exists health_consent_insert on public.%I', _t);
    execute format('create policy health_consent_insert on public.%I as restrictive for insert to authenticated with check (%s)', _t, _consent);
  end loop;
end $$;

grant select, insert, delete on public.performance_tests to authenticated;
grant select, insert, update, delete on public.sport_sessions to authenticated;

drop policy if exists performance_tests_insert on public.performance_tests;
create policy performance_tests_insert on public.performance_tests for insert to authenticated
  with check (athlete_id = (select auth.uid()) or athlete_id in (select public.my_athlete_ids('coaching')));
drop policy if exists performance_tests_delete on public.performance_tests;
create policy performance_tests_delete on public.performance_tests for delete to authenticated
  using (athlete_id = (select auth.uid())
         or (created_by = (select auth.uid()) and athlete_id in (select public.my_athlete_ids('coaching'))));
-- Con l'abbonamento scaduto il coach legge soltanto.
drop policy if exists billing_insert on public.performance_tests;
create policy billing_insert on public.performance_tests as restrictive for insert to authenticated
  with check (athlete_id = (select auth.uid()) or (select public.i_can_work()));

drop policy if exists sport_sessions_insert on public.sport_sessions;
create policy sport_sessions_insert on public.sport_sessions for insert to authenticated
  with check (athlete_id = (select auth.uid()));
drop policy if exists sport_sessions_update on public.sport_sessions;
create policy sport_sessions_update on public.sport_sessions for update to authenticated
  using (athlete_id = (select auth.uid())) with check (athlete_id = (select auth.uid()));
drop policy if exists sport_sessions_delete on public.sport_sessions;
create policy sport_sessions_delete on public.sport_sessions for delete to authenticated
  using (athlete_id = (select auth.uid()));
drop policy if exists health_consent_update on public.sport_sessions;
create policy health_consent_update on public.sport_sessions as restrictive for update to authenticated
  using (true) with check ((select public.i_have_health_consent()));

-- -----------------------------------------------------------------------------
-- 4. Copia dei dati: in più le due tabelle nuove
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
      ('profiles', 'id'), ('user_roles', 'user_id'), ('professional_profiles', 'user_id'), ('health_consents', 'user_id'),
      ('billing_accounts', 'user_id'), ('studio_members', 'owner_id'), ('studio_members', 'member_id'),
      ('athlete_assignments', 'athlete_id'), ('athlete_assignments', 'professional_id'),
      ('assignment_invitations', 'professional_id'),
      ('check_ins', 'athlete_id'), ('body_measurements', 'athlete_id'), ('journal_entries', 'athlete_id'),
      ('food_diary_entries', 'athlete_id'), ('workout_plans', 'athlete_id'), ('workout_blocks', 'athlete_id'),
      ('workout_exercises', 'athlete_id'), ('workout_set_logs', 'athlete_id'), ('performance_tests', 'athlete_id'), ('sport_sessions', 'athlete_id'), ('nutrition_plans', 'athlete_id'),
      ('nutrition_meals', 'athlete_id'), ('nutrition_anamnesis', 'athlete_id'),
      ('custom_exercises', 'user_id'), ('workout_templates', 'created_by'),
      ('planned_workouts', 'athlete_id'), ('appointments', 'athlete_id'), ('appointments', 'professional_id'),
      ('notifications', 'user_id'),
      ('coaching_notes', 'created_by'), ('nutrition_notes', 'created_by')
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
