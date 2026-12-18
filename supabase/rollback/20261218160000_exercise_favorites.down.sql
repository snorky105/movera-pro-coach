-- Annulla 20261218160000_exercise_favorites.sql. I preferiti si perdono; le schede non cambiano.
begin;
drop table if exists public.exercise_favorites;
commit;
