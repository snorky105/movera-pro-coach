-- Annulla 20261218120000_techniques.sql. Le tecniche passano nelle note, così non si perdono.
-- Poi rieseguire 20261218110000_rest_text.sql (idempotente): ripristina save_exercise_details.
begin;
update public.workout_exercises
   set notes = concat_ws('. ', nullif(array_to_string(techniques, ', '), ''), technique_note, notes)
 where techniques <> '{}' or technique_note is not null;
alter table public.workout_exercises drop column techniques, drop column technique_note;
commit;
