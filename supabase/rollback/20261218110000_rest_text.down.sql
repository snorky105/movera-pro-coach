-- Annulla 20261218110000_rest_text.sql. I secondi restano; si perdono solo i testi non convertibili
-- e gli intervalli, che prima non si potevano scrivere: qui finiscono nelle note.
-- Poi rieseguire la sezione 4 di 20261218100000_exercise_kinds.sql (save_exercise_details).
begin;
update public.workout_exercises
   set notes = concat_ws('. ', 'Recupero ' || rest, notes)
 where rest is not null and rest is distinct from rest_seconds || 's';
alter table public.workout_exercises drop column rest;
commit;
