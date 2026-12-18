-- =============================================================================
-- Movera Pro Coach - Serie diverse nello stesso esercizio: 2 x 6-8, poi 3 x 10-12.
-- Richiede: 20261218120000. Idempotente.
--
-- Ogni gruppo di serie è una riga di workout_exercises, con le proprie ripetizioni, recupero e
-- tecniche: così le serie registrate, i volumi e i progressi funzionano come prima. `continues`
-- dice che la riga è lo stesso esercizio di quella prima (src/lib/exerciseGroups.ts).
-- Per tornare indietro: supabase/rollback/20261218130000_split_sets.down.sql
-- =============================================================================
alter table public.workout_exercises add column if not exists continues boolean not null default false;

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
    technique_note = case when _v ? 'techniques' then nullif(btrim(_v ->> 'technique_note'), '') else e.technique_note end,
    continues = coalesce((_v ->> 'continues')::boolean, e.continues)
  where e.id = _id
$$;
