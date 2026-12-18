-- Annulla 20261218100000_exercise_kinds.sql. Da eseguire a mano (SQL Editor o psql), dopo aver
-- annullato le migrazioni successive e prima di rimettere online la versione precedente dell'app.
-- Poi rieseguire 20261217170000_exercise_muscles.sql (idempotente): ripristina save_workout_plan.
-- Il ritmo aggiunto alle note resta: pace_s_km non era stato toccato.
begin;
alter type public.exercise_kind rename to exercise_kind_new;
create type public.exercise_kind as enum ('load', 'run', 'swim', 'bike', 'time');
alter table public.workout_exercises alter column kind drop default;
alter table public.workout_exercises alter column kind type public.exercise_kind using kind::text::public.exercise_kind;
alter table public.workout_exercises alter column kind set default 'load';
alter table public.sports alter column default_kind drop default;
alter table public.sports alter column default_kind type public.exercise_kind using default_kind::text::public.exercise_kind;
alter table public.sports alter column default_kind set default 'load';
drop type public.exercise_kind_new;
commit;

begin;
update public.workout_exercises set kind = legacy_kind::public.exercise_kind where legacy_kind is not null and kind = 'time';
alter table public.workout_exercises drop column legacy_kind;
update public.workout_templates t
   set blocks = (
     select jsonb_agg(case when jsonb_typeof(b.v -> 'exercises') = 'array' then b.v || jsonb_build_object('exercises', (
       select coalesce(jsonb_agg(
         case when e.v ? 'legacy_kind' then (e.v - 'legacy_kind') || jsonb_build_object('kind', e.v ->> 'legacy_kind') else e.v end order by e.n), '[]'::jsonb)
       from jsonb_array_elements(b.v -> 'exercises') with ordinality as e(v, n))) else b.v end order by b.n)
     from jsonb_array_elements(t.blocks) with ordinality as b(v, n))
 where jsonb_path_exists(t.blocks, '$[*].exercises[*].legacy_kind');
update public.sports s set default_kind = v.kind::public.exercise_kind
from (values ('running', 'run'), ('trail-running', 'run'), ('athletics', 'run'), ('triathlon', 'run'),
             ('cycling', 'bike'), ('swimming', 'swim')) as v(id, kind)
where s.id = v.id;
drop function public.save_exercise_details(uuid, jsonb);
commit;
