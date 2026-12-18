-- =============================================================================
-- Movera Pro Coach - Tipi di esercizio: restano "load" e "time". Corsa, nuoto e bici
-- diventano "time", che ha già distanza e durata.
-- Richiede: 20261217180000. Non perde dati: il tipo di prima resta in legacy_kind, il ritmo
-- passa nelle note (dove il coach lo può modificare) e pace_s_km non viene toccato.
-- Per tornare indietro: supabase/rollback/20261218100000_exercise_kinds.down.sql
-- =============================================================================

-- "4:30/km", "1:45/100 m", "30 km/h": lo stesso testo che mostrava l'app.
create function public._pace_text(_kind text, _pace numeric)
returns text language sql immutable set search_path = ''
as $$
  select case
    when _pace is null or _pace <= 0 then null
    when _kind = 'bike' then 'Velocità ' || replace(trim_scale(round(3600 / _pace, 1))::text, '.', ',') || ' km/h'
    else 'Ritmo ' || (s / 60)::text || ':' || lpad((s % 60)::text, 2, '0') || case _kind when 'swim' then '/100 m' else '/km' end
  end
  from (select round(case _kind when 'swim' then _pace / 10 else _pace end)::int as s) x
$$;

-- -----------------------------------------------------------------------------
-- 1. Schede: non è una modifica del coach, quindi la data di aggiornamento resta
-- -----------------------------------------------------------------------------
alter table public.workout_exercises add column legacy_kind text check (legacy_kind in ('run', 'swim', 'bike'));
comment on column public.workout_exercises.legacy_kind is 'Tipo prima di 20261218100000, per poter tornare indietro';

alter table public.workout_exercises disable trigger trg_audit;
update public.workout_exercises
   set legacy_kind = kind::text,
       kind = 'time',
       notes = nullif(concat_ws('. ', public._pace_text(kind::text, pace_s_km), notes), '')
 where kind::text in ('run', 'swim', 'bike');
alter table public.workout_exercises enable trigger trg_audit;

-- -----------------------------------------------------------------------------
-- 2. Modelli: stessa conversione dentro il JSON
-- -----------------------------------------------------------------------------
alter table public.workout_templates disable trigger trg_audit;
update public.workout_templates t
   set blocks = (
     select coalesce(jsonb_agg(
       case when jsonb_typeof(b.v -> 'exercises') = 'array' then b.v || jsonb_build_object('exercises', (
         select coalesce(jsonb_agg(
           case when e.v ->> 'kind' in ('run', 'swim', 'bike') then e.v || jsonb_build_object(
             'kind', 'time', 'legacy_kind', e.v ->> 'kind',
             'notes', nullif(concat_ws('. ', public._pace_text(e.v ->> 'kind', (e.v ->> 'pace_s_km')::numeric), e.v ->> 'notes'), ''))
           else e.v end order by e.n), '[]'::jsonb)
         from jsonb_array_elements(b.v -> 'exercises') with ordinality as e(v, n)))
       else b.v end order by b.n), '[]'::jsonb)
     from jsonb_array_elements(t.blocks) with ordinality as b(v, n))
 where jsonb_path_exists(t.blocks, '$[*].exercises[*] ? (@.kind == "run" || @.kind == "swim" || @.kind == "bike")');
alter table public.workout_templates enable trigger trg_audit;

drop function public._pace_text(text, numeric);

-- -----------------------------------------------------------------------------
-- 3. Sport e tipo: i valori tolti non si possono più scrivere
-- -----------------------------------------------------------------------------
update public.sports set default_kind = 'time' where default_kind::text in ('run', 'swim', 'bike');

alter type public.exercise_kind rename to exercise_kind_old;
create type public.exercise_kind as enum ('load', 'time');
alter table public.workout_exercises alter column kind drop default;
alter table public.workout_exercises alter column kind type public.exercise_kind using kind::text::public.exercise_kind;
alter table public.workout_exercises alter column kind set default 'load';
alter table public.sports alter column default_kind drop default;
alter table public.sports alter column default_kind type public.exercise_kind using default_kind::text::public.exercise_kind;
alter table public.sports alter column default_kind set default 'load';
drop type public.exercise_kind_old;

-- -----------------------------------------------------------------------------
-- 4. Salvataggio. I campi facoltativi dell'esercizio stanno in una funzione a parte: per
--    aggiungerne uno si riscrive solo quella. Un'app che non conosce un campo non lo manda,
--    e il valore salvato resta. SECURITY INVOKER: valgono le policy di chi chiama.
-- -----------------------------------------------------------------------------
create or replace function public.save_exercise_details(_id uuid, _v jsonb)
returns void language sql set search_path = ''
as $$
  update public.workout_exercises e set
    muscle = case when _v ? 'muscle' then _v ->> 'muscle' else e.muscle end,
    secondary_muscles = case
      when not _v ? 'muscle' then e.secondary_muscles
      when jsonb_typeof(_v -> 'secondary_muscles') = 'array' then array(select jsonb_array_elements_text(_v -> 'secondary_muscles'))
    end
  where e.id = _id
$$;
revoke execute on function public.save_exercise_details(uuid, jsonb) from public, anon;
grant  execute on function public.save_exercise_details(uuid, jsonb) to authenticated;

-- Come in 20261217170000, con i tipi nuovi e i campi facoltativi affidati alla funzione qui sopra.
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
              -- Un'app non ancora aggiornata può mandare i tipi di prima.
              (case when _ex.v ->> 'kind' in ('run', 'swim', 'bike') then 'time'
                    else coalesce(_ex.v ->> 'kind', 'load') end)::public.exercise_kind,
              (_ex.v ->> 'distance_m')::int, (_ex.v ->> 'duration_s')::int, (_ex.v ->> 'pace_s_km')::numeric)
      on conflict (id) do update
        set position = excluded.position, exercise_name = excluded.exercise_name, sets = excluded.sets,
            reps = excluded.reps, load_kg = excluded.load_kg, rest_seconds = excluded.rest_seconds,
            rpe = excluded.rpe, notes = excluded.notes,
            -- Una versione dell'app che non conosce questi campi non li azzera.
            kind       = case when _ex.v ? 'kind' then excluded.kind       else e.kind       end,
            distance_m = case when _ex.v ? 'kind' then excluded.distance_m else e.distance_m end,
            duration_s = case when _ex.v ? 'kind' then excluded.duration_s else e.duration_s end,
            pace_s_km  = coalesce(excluded.pace_s_km, e.pace_s_km)
        where e.block_id = excluded.block_id;
      if not found then
        raise exception 'exercise does not belong to this block' using errcode = '42501';
      end if;
      perform public.save_exercise_details(_eid, _ex.v);
      _exs := _exs || _eid;
    end loop;
  end loop;

  delete from public.workout_exercises e
   using public.workout_blocks b
   where b.id = e.block_id and b.plan_id = _id and e.id <> all (_exs);
  delete from public.workout_blocks where plan_id = _id and id <> all (_blocks);
  return _id;
end $$;
