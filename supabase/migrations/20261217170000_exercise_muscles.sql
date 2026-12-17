-- =============================================================================
-- Movera Pro Coach - Muscoli di un esercizio, per contare le serie settimanali.
-- Richiede: 20261217160000. Idempotente.
--
-- NULL = li riconosce l'app dal nome (src/lib/muscles.ts). Si salvano solo se scelti a mano.
-- =============================================================================

alter table public.workout_exercises
  add column if not exists muscle            text,
  add column if not exists secondary_muscles text[];
alter table public.workout_exercises drop constraint if exists workout_exercises_muscles_check;
alter table public.workout_exercises add constraint workout_exercises_muscles_check check (
  (muscle is null or muscle in ('Petto', 'Schiena', 'Spalle', 'Bicipiti', 'Tricipiti', 'Quadricipiti', 'Femorali', 'Glutei', 'Polpacci', 'Core'))
  and (secondary_muscles is null or secondary_muscles <@ array['Petto', 'Schiena', 'Spalle', 'Bicipiti', 'Tricipiti', 'Quadricipiti', 'Femorali', 'Glutei', 'Polpacci', 'Core']));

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
         kind, distance_m, duration_s, pace_s_km, muscle, secondary_muscles)
      values (_eid, _bid, _athlete_id, _ex.pos, _ex.v ->> 'exercise_name', (_ex.v ->> 'sets')::smallint,
              _ex.v ->> 'reps', (_ex.v ->> 'load_kg')::numeric, (_ex.v ->> 'rest_seconds')::int,
              (_ex.v ->> 'rpe')::numeric, _ex.v ->> 'notes',
              coalesce(_ex.v ->> 'kind', 'load')::public.exercise_kind, (_ex.v ->> 'distance_m')::int,
              (_ex.v ->> 'duration_s')::int, (_ex.v ->> 'pace_s_km')::numeric, _ex.v ->> 'muscle',
              case when jsonb_typeof(_ex.v -> 'secondary_muscles') = 'array'
                   then array(select jsonb_array_elements_text(_ex.v -> 'secondary_muscles')) end)
      on conflict (id) do update
        set position = excluded.position, exercise_name = excluded.exercise_name, sets = excluded.sets,
            reps = excluded.reps, load_kg = excluded.load_kg, rest_seconds = excluded.rest_seconds,
            rpe = excluded.rpe, notes = excluded.notes,
            -- Una versione dell'app che non conosce questi campi non li azzera.
            kind       = case when _ex.v ? 'kind' then excluded.kind       else e.kind       end,
            distance_m = case when _ex.v ? 'kind' then excluded.distance_m else e.distance_m end,
            duration_s = case when _ex.v ? 'kind' then excluded.duration_s else e.duration_s end,
            pace_s_km  = case when _ex.v ? 'kind' then excluded.pace_s_km  else e.pace_s_km  end,
            muscle            = case when _ex.v ? 'muscle' then excluded.muscle            else e.muscle            end,
            secondary_muscles = case when _ex.v ? 'muscle' then excluded.secondary_muscles else e.secondary_muscles end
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
