-- Annulla 20261218190000_nutrition_core.sql. Giornate, voci, aderenza, ricette e modelli vanno persi:
-- dei piani strutturati restano solo i pasti con i loro totali. Prima riportare il sito alla versione precedente.
drop policy if exists nutrition_plans_select on public.nutrition_plans;
create policy nutrition_plans_select on public.nutrition_plans for select to authenticated using (
  (athlete_id = (select auth.uid()) and (owner = 'athlete' or status <> 'draft'))
  or (athlete_id in (select public.my_athlete_ids()) and (owner = 'professional' or status <> 'draft')));

create or replace function public.save_nutrition_plan(_athlete_id uuid, _plan jsonb)
returns uuid language plpgsql set search_path = ''
as $$
declare
  _id uuid := nullif(_plan ->> 'id', '')::uuid;
begin
  if _id is null then
    insert into public.nutrition_plans
      (athlete_id, title, description, start_date, end_date, kcal_target, protein_g, carbs_g, fat_g)
    values (_athlete_id, _plan ->> 'title', _plan ->> 'description',
            (_plan ->> 'start_date')::date, (_plan ->> 'end_date')::date, (_plan ->> 'kcal_target')::int,
            (_plan ->> 'protein_g')::numeric, (_plan ->> 'carbs_g')::numeric, (_plan ->> 'fat_g')::numeric)
    returning id into _id;
  else
    update public.nutrition_plans
       set title = _plan ->> 'title', description = _plan ->> 'description',
           start_date = (_plan ->> 'start_date')::date, end_date = (_plan ->> 'end_date')::date,
           kcal_target = (_plan ->> 'kcal_target')::int, protein_g = (_plan ->> 'protein_g')::numeric,
           carbs_g = (_plan ->> 'carbs_g')::numeric, fat_g = (_plan ->> 'fat_g')::numeric
     where id = _id and athlete_id = _athlete_id;
    if not found then
      raise exception 'nutrition plan not found or not editable' using errcode = '42501';
    end if;
    delete from public.nutrition_meals where plan_id = _id;
  end if;

  insert into public.nutrition_meals
    (plan_id, athlete_id, position, day_of_week, meal_type, name, description, notes, kcal, protein_g, carbs_g, fat_g)
  select _id, _athlete_id, (t.n - 1)::int, (t.v ->> 'day_of_week')::smallint,
         coalesce(t.v ->> 'meal_type', 'other')::public.meal_type, t.v ->> 'name', t.v ->> 'description', t.v ->> 'notes',
         (t.v ->> 'kcal')::int, (t.v ->> 'protein_g')::numeric, (t.v ->> 'carbs_g')::numeric, (t.v ->> 'fat_g')::numeric
  from jsonb_array_elements(coalesce(_plan -> 'meals', '[]'::jsonb)) with ordinality as t(v, n);
  return _id;
end $$;

create or replace function public.export_my_data()
returns jsonb language plpgsql stable set search_path = ''
as $$
declare
  _uid    uuid := (select auth.uid());
  _out    jsonb := '{}';
  _rows   jsonb;
  _log    jsonb := '[]';
  _before bigint;
  r       record;
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  for r in select * from (values
      ('profiles', 'id'), ('user_roles', 'user_id'), ('professional_profiles', 'user_id'), ('health_consents', 'user_id'),
      ('billing_accounts', 'user_id'), ('studio_members', 'owner_id'), ('studio_members', 'member_id'),
      ('athlete_assignments', 'athlete_id'), ('athlete_assignments', 'professional_id'),
      ('assignment_invitations', 'professional_id'),
      ('check_ins', 'athlete_id'), ('body_measurements', 'athlete_id'), ('journal_entries', 'athlete_id'),
      ('food_diary_entries', 'athlete_id'), ('workout_plans', 'athlete_id'), ('workout_blocks', 'athlete_id'),
      ('workout_exercises', 'athlete_id'), ('workout_set_logs', 'athlete_id'), ('performance_tests', 'athlete_id'), ('sport_sessions', 'athlete_id'), ('nutrition_plans', 'athlete_id'),
      ('nutrition_meals', 'athlete_id'), ('nutrition_anamnesis', 'athlete_id'),
      ('custom_exercises', 'user_id'), ('workout_templates', 'created_by'),
      ('planned_workouts', 'athlete_id'), ('appointments', 'athlete_id'), ('appointments', 'professional_id'),
      ('notifications', 'user_id'),
      ('coaching_notes', 'created_by'), ('nutrition_notes', 'created_by')
    ) as v(t, c)
  loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x where x.%I = $1', r.t, r.c)
      into _rows using _uid;
    _out := _out || jsonb_build_object(r.t, coalesce(_out -> r.t, '[]') || _rows);
  end loop;

  loop
    select jsonb_agg(to_jsonb(a) order by a.id desc), min(a.id) into _rows, _before
    from public.get_activity(false, null, _before, 100) a;
    exit when _rows is null;
    _log := _log || _rows;
  end loop;
  return _out || jsonb_build_object('activity', _log);
end $$;

drop table if exists public.shopping_lists, public.nutrition_day_choices, public.nutrition_meal_logs,
  public.nutrition_meal_items, public.nutrition_templates, public.recipes, public.foods;
-- Le alternative diventerebbero pasti in più, e le giornate oltre la prima si sommerebbero.
delete from public.nutrition_meals m where alternative_to is not null or exists (
  select 1 from public.nutrition_days d where d.id = m.day_id and d.position > 0);
alter table public.nutrition_meals
  drop constraint if exists nutrition_meals_alternative_fk,
  drop constraint if exists nutrition_meals_day_fk,
  drop constraint if exists nutrition_meals_id_athlete_unique,
  drop constraint if exists nutrition_meals_id_plan_unique,
  drop column if exists day_id, drop column if exists alternative_to, drop column if exists is_flexible,
  drop column if exists time_of_day, drop column if exists fiber_g;
drop table if exists public.nutrition_days;
drop type if exists public.nutrition_day_kind;
