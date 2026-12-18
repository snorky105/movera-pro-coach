-- Annulla 20261218130000_split_sets.sql. Non si perde nulla: i gruppi tornano a essere esercizi
-- di fila con lo stesso nome.
-- Poi rieseguire 20261218120000_techniques.sql (idempotente): ripristina save_exercise_details.
alter table public.workout_exercises drop column continues;
