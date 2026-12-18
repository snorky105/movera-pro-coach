-- =============================================================================
-- Movera Pro Coach - Tecniche di intensità: una o più per riga della scheda, con una nota.
-- Richiede: 20261218110000. Idempotente.
--
-- Sono testo e non un elenco chiuso: il coach ne può scrivere di proprie. Quelle proposte
-- stanno in src/lib/techniques.ts.
-- Per tornare indietro: supabase/rollback/20261218120000_techniques.down.sql
-- =============================================================================
alter table public.workout_exercises
  add column if not exists techniques     text[] not null default '{}',
  add column if not exists technique_note text;
alter table public.workout_exercises drop constraint if exists workout_exercises_techniques_check;
alter table public.workout_exercises add constraint workout_exercises_techniques_check check (
  cardinality(techniques) <= 8 and char_length(array_to_string(techniques, '')) <= 8 * 40
  and array_position(techniques, null) is null and char_length(technique_note) <= 300);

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
    rest = nullif(btrim(_v ->> 'rest'), ''),
    techniques = case when _v ? 'techniques' then array(select jsonb_array_elements_text(_v -> 'techniques')) else e.techniques end,
    technique_note = case when _v ? 'techniques' then nullif(btrim(_v ->> 'technique_note'), '') else e.technique_note end
  where e.id = _id
$$;
