-- Annulla 20261218210000_nutrition_read_only.sql: ricrea vuote le tabelle per pasti e giornate.
alter table public.shopping_lists
  add column if not exists extras jsonb not null default '[]' check (jsonb_typeof(extras) = 'array' and octet_length(extras::text) <= 20000);

create table if not exists public.nutrition_meal_logs (
  id             uuid primary key default gen_random_uuid(),
  athlete_id     uuid not null references public.profiles(id) on delete cascade,
  day            date not null,
  meal_id        uuid,
  alternative_id uuid, -- pasto alternativo scelto al posto di meal_id
  meal_name      text not null check (char_length(btrim(meal_name)) between 1 and 200),
  meal_type      public.meal_type not null default 'other',
  -- 'planned': sostituzioni già scelte per un pasto non ancora consumato.
  status         text not null check (status in ('planned', 'done', 'partial', 'skipped')),
  swaps          jsonb not null default '[]' check (jsonb_typeof(swaps) = 'array' and octet_length(swaps::text) <= 30000),
  kcal           integer      check (kcal >= 0),
  protein_g      numeric(6,1) check (protein_g >= 0),
  carbs_g        numeric(6,1) check (carbs_g   >= 0),
  fat_g          numeric(6,1) check (fat_g     >= 0),
  notes          text check (char_length(notes) <= 500),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  created_by     uuid references auth.users(id) on delete set null,
  constraint nutrition_meal_logs_unique unique (athlete_id, day, meal_id),
  constraint nutrition_meal_logs_meal_fk foreign key (meal_id, athlete_id)
    references public.nutrition_meals (id, athlete_id) on delete set null (meal_id),
  constraint nutrition_meal_logs_alternative_fk foreign key (alternative_id, athlete_id)
    references public.nutrition_meals (id, athlete_id) on delete set null (alternative_id)
);
create index if not exists idx_nutrition_meal_logs_meal on public.nutrition_meal_logs (meal_id, athlete_id);
create index if not exists idx_nutrition_meal_logs_alternative on public.nutrition_meal_logs (alternative_id, athlete_id);
create index if not exists idx_nutrition_meal_logs_created_by on public.nutrition_meal_logs (created_by);

-- Giornata scelta a mano, es. allenamento spostato: prevale sul calendario.
create table if not exists public.nutrition_day_choices (
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  day        date not null,
  day_id     uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  primary key (athlete_id, day),
  constraint nutrition_day_choices_day_fk foreign key (day_id, athlete_id)
    references public.nutrition_days (id, athlete_id) on delete cascade
);
create index if not exists idx_nutrition_day_choices_day on public.nutrition_day_choices (day_id, athlete_id);
create index if not exists idx_nutrition_day_choices_created_by on public.nutrition_day_choices (created_by);

do $$
declare
  _t    text;
  _me   text := '(select auth.uid())';
  _rule text;
begin
  foreach _t in array array['nutrition_meal_logs', 'nutrition_day_choices'] loop
    execute format('create or replace trigger trg_audit before insert or update on public.%I for each row execute function public.tg_audit()', _t);
    execute format('create or replace trigger trg_forbid_athlete_change before update on public.%I for each row execute function public.tg_forbid_athlete_change()', _t);
    execute format('revoke all on public.%I from public, anon, authenticated', _t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', _t);
    execute format('grant all on public.%I to service_role', _t);
    execute format('alter table public.%I enable row level security', _t);
    _rule := format('athlete_id = %s and (select public.i_have_health_consent())', _me) || case _t
      when 'nutrition_meal_logs' then $p$ and (status = 'planned' or day <= current_date + 1)
        and (meal_id is null or exists (select 1 from public.nutrition_meals m where m.id = meal_id))
        and (alternative_id is null or exists (select 1 from public.nutrition_meals m where m.id = alternative_id))$p$
      else ' and exists (select 1 from public.nutrition_days d where d.id = day_id)' end;
    execute format('create policy %I on public.%I for select to authenticated using (athlete_id = %s or athlete_id in (select public.my_athlete_ids()))', _t || '_select', _t, _me);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)', _t || '_insert', _t, _rule);
    execute format('create policy %I on public.%I for update to authenticated using (athlete_id = %s) with check (%s)', _t || '_update', _t, _me, _rule);
    execute format('create policy %I on public.%I for delete to authenticated using (athlete_id = %s)', _t || '_delete', _t, _me);
  end loop;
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
      ('workout_exercises', 'athlete_id'), ('workout_set_logs', 'athlete_id'), ('performance_tests', 'athlete_id'), ('sport_sessions', 'athlete_id'),
      ('nutrition_plans', 'athlete_id'), ('nutrition_days', 'athlete_id'), ('nutrition_meals', 'athlete_id'),
      ('nutrition_meal_items', 'athlete_id'), ('nutrition_meal_logs', 'athlete_id'), ('nutrition_day_choices', 'athlete_id'),
      ('shopping_lists', 'athlete_id'), ('nutrition_anamnesis', 'athlete_id'),
      ('foods', 'created_by'), ('recipes', 'created_by'), ('nutrition_templates', 'created_by'),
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
