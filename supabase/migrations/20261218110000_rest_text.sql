-- =============================================================================
-- Movera Pro Coach - Recupero come testo libero: "90s", "2'", "1'30''", "60-90s".
-- Richiede: 20261218100000. Idempotente.
--
-- rest_seconds resta e serve al timer dell'atleta: lo calcola l'app dal testo. Le schede già
-- scritte hanno rest NULL e l'app mostra i secondi.
-- Per tornare indietro: supabase/rollback/20261218110000_rest_text.down.sql
-- =============================================================================
alter table public.workout_exercises add column if not exists rest text;
alter table public.workout_exercises drop constraint if exists workout_exercises_rest_check;
alter table public.workout_exercises add constraint workout_exercises_rest_check check (char_length(rest) between 1 and 40);

create or replace function public.save_exercise_details(_id uuid, _v jsonb)
returns void language sql set search_path = ''
as $$
  update public.workout_exercises e set
    muscle = case when _v ? 'muscle' then _v ->> 'muscle' else e.muscle end,
    secondary_muscles = case
      when not _v ? 'muscle' then e.secondary_muscles
      when jsonb_typeof(_v -> 'secondary_muscles') = 'array' then array(select jsonb_array_elements_text(_v -> 'secondary_muscles'))
    end,
    -- Un'app non aggiornata salva solo i secondi: un testo rimasto da prima potrebbe contraddirli.
    rest = nullif(btrim(_v ->> 'rest'), '')
  where e.id = _id
$$;
