-- =============================================================================
-- Movera Pro Coach - Esercizi di resistenza (distanza, durata, ritmo) e modelli di scheda.
-- Richiede: 20261216220000, 20261216250000. Idempotente.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Come si misura un esercizio
-- -----------------------------------------------------------------------------
--   load : serie, ripetizioni, carico
--   run  : distanza, durata, ritmo al km
--   swim : distanza, durata, ritmo ai 100 m
--   bike : distanza, durata, velocità
--   time : durata o distanza, con eventuale carico (circuiti, isometrie, round, slitta)
do $$ begin
  create type public.exercise_kind as enum ('load', 'run', 'swim', 'bike', 'time');
exception when duplicate_object then null; end $$;

-- Tipo proposto per i nuovi esercizi di una scheda di quello sport.
alter table public.sports add column if not exists default_kind public.exercise_kind not null default 'load';
update public.sports s set default_kind = v.kind::public.exercise_kind
from (values ('running', 'run'), ('trail-running', 'run'), ('athletics', 'run'), ('triathlon', 'run'),
             ('cycling', 'bike'), ('swimming', 'swim'), ('combat', 'time'), ('hyrox', 'time'),
             ('yoga-pilates', 'time')) as v(id, kind)
where s.id = v.id and s.default_kind = 'load';

-- -----------------------------------------------------------------------------
-- 2. Prescrizione: il ritmo è sempre in secondi al km, l'app lo mostra nell'unità giusta
-- -----------------------------------------------------------------------------
alter table public.workout_exercises
  add column if not exists kind       public.exercise_kind not null default 'load',
  add column if not exists distance_m integer      check (distance_m between 1 and 1000000),
  add column if not exists duration_s integer      check (duration_s between 1 and 360000),
  add column if not exists pace_s_km  numeric(8,3) check (pace_s_km between 20 and 10000);

-- -----------------------------------------------------------------------------
-- 3. Serie eseguite
-- -----------------------------------------------------------------------------
alter table public.workout_set_logs
  add column if not exists distance_m integer check (distance_m between 1 and 1000000),
  add column if not exists duration_s integer check (duration_s between 1 and 360000);
alter table public.workout_set_logs drop constraint if exists workout_set_logs_not_empty;
alter table public.workout_set_logs add constraint workout_set_logs_not_empty
  check (num_nonnulls(reps, load_kg, distance_m, duration_s) > 0);

-- -----------------------------------------------------------------------------
-- 4. Modelli di scheda: privati del coach che li crea
-- -----------------------------------------------------------------------------
-- `blocks` ha la stessa forma accettata da save_workout_plan, senza id: assegnare un
-- modello ne fa una copia, quindi modificarlo dopo non tocca le schede già assegnate.
create table if not exists public.workout_templates (
  id          uuid primary key default gen_random_uuid(),
  created_by  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 120),
  description text check (char_length(description) <= 5000),
  sport       text references public.sports(id),
  blocks      jsonb not null default '[]' check (jsonb_typeof(blocks) = 'array' and octet_length(blocks::text) <= 200000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists idx_workout_templates_owner on public.workout_templates (created_by, updated_at desc);
create index if not exists idx_workout_templates_sport on public.workout_templates (sport);

drop trigger if exists trg_audit on public.workout_templates;
create trigger trg_audit before insert or update on public.workout_templates
  for each row execute function public.tg_audit();

revoke all on public.workout_templates from public, anon, authenticated;
grant select, delete on public.workout_templates to authenticated;
grant insert (title, description, sport, blocks), update (title, description, sport, blocks)
  on public.workout_templates to authenticated;
grant all on public.workout_templates to service_role;
alter table public.workout_templates enable row level security;

drop policy if exists workout_templates_select on public.workout_templates;
create policy workout_templates_select on public.workout_templates for select to authenticated
  using (created_by = (select auth.uid()));
drop policy if exists workout_templates_insert on public.workout_templates;
create policy workout_templates_insert on public.workout_templates for insert to authenticated
  with check (created_by = (select auth.uid()) and public.has_role((select auth.uid()), 'coach'));
drop policy if exists workout_templates_update on public.workout_templates;
create policy workout_templates_update on public.workout_templates for update to authenticated
  using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));
drop policy if exists workout_templates_delete on public.workout_templates;
create policy workout_templates_delete on public.workout_templates for delete to authenticated
  using (created_by = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- 5. Funzioni esistenti: come in 20261216220000 e 20261216250000, più i campi nuovi
-- -----------------------------------------------------------------------------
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
    insert into public.workout_plans (athlete_id, title, description, start_date, end_date, sport)
    values (_athlete_id, _plan ->> 'title', _plan ->> 'description',
            (_plan ->> 'start_date')::date, (_plan ->> 'end_date')::date, nullif(_plan ->> 'sport', ''))
    returning id into _id;
  else
    update public.workout_plans
       set title = _plan ->> 'title', description = _plan ->> 'description',
           start_date = (_plan ->> 'start_date')::date, end_date = (_plan ->> 'end_date')::date,
           -- Una versione dell'app che non conosce il campo non lo azzera.
           sport = case when _plan ? 'sport' then nullif(_plan ->> 'sport', '') else sport end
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
        (id, block_id, athlete_id, position, exercise_name, sets, reps, load_kg, rest_seconds, rpe, notes,
         kind, distance_m, duration_s, pace_s_km)
      values (_eid, _bid, _athlete_id, _ex.pos, _ex.v ->> 'exercise_name', (_ex.v ->> 'sets')::smallint,
              _ex.v ->> 'reps', (_ex.v ->> 'load_kg')::numeric, (_ex.v ->> 'rest_seconds')::int,
              (_ex.v ->> 'rpe')::numeric, _ex.v ->> 'notes',
              coalesce(_ex.v ->> 'kind', 'load')::public.exercise_kind, (_ex.v ->> 'distance_m')::int,
              (_ex.v ->> 'duration_s')::int, (_ex.v ->> 'pace_s_km')::numeric)
      on conflict (id) do update
        set position = excluded.position, exercise_name = excluded.exercise_name, sets = excluded.sets,
            reps = excluded.reps, load_kg = excluded.load_kg, rest_seconds = excluded.rest_seconds,
            rpe = excluded.rpe, notes = excluded.notes,
            -- Una versione dell'app che non conosce questi campi non li azzera.
            kind       = case when _ex.v ? 'kind' then excluded.kind       else e.kind       end,
            distance_m = case when _ex.v ? 'kind' then excluded.distance_m else e.distance_m end,
            duration_s = case when _ex.v ? 'kind' then excluded.duration_s else e.duration_s end,
            pace_s_km  = case when _ex.v ? 'kind' then excluded.pace_s_km  else e.pace_s_km  end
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
      ('custom_exercises', 'user_id'), ('workout_templates', 'created_by'), ('athletes', 'coach_id'), ('athlete_daily_logs', 'coach_id')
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
