-- =============================================================================
-- Movera Pro Coach - Piani alimentari strutturati: giornate ON/OFF, alimenti con sostituti,
-- ricette, modelli, aderenza e lista della spesa.
-- Richiede: tutte le migrazioni fino a 20261218180000. Idempotente. Postgres 15+.
--
-- Scrive i piani solo il nutrizionista; il coach legge solo quello attivo. I calcoli li fa
-- l'app (src/lib/nutrition.ts): qui si conservano i valori, non le formule.
-- Per tornare indietro: supabase/rollback/20261218190000_nutrition_core.down.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Alimenti, ricette e modelli: il materiale del nutrizionista
-- -----------------------------------------------------------------------------
-- Valori per 100 g di parte edibile. carbs_g sono i carboidrati disponibili, senza la fibra,
-- come nelle etichette europee. created_by NULL = catalogo comune, altrimenti privato.
create table if not exists public.foods (
  id          uuid primary key default gen_random_uuid(),
  created_by  uuid default auth.uid() references auth.users(id) on delete cascade,
  source      text not null default 'custom' check (source ~ '^[a-z0-9-]{2,20}$'),
  source_ref  text,
  name        text not null check (char_length(btrim(name)) between 1 and 120),
  category    text check (char_length(category) <= 60),
  swap_group  text check (char_length(swap_group) <= 60),
  kcal        numeric(6,1) not null check (kcal between 0 and 950),
  protein_g   numeric(5,1) not null check (protein_g between 0 and 100),
  carbs_g     numeric(5,1) not null check (carbs_g between 0 and 100),
  fat_g       numeric(5,1) not null check (fat_g between 0 and 100),
  fiber_g     numeric(5,1) check (fiber_g between 0 and 100),
  -- Altri nutrienti, es. {"iron_mg": 1.2}. Chiave assente = valore sconosciuto, non zero.
  micros      jsonb not null default '{}' check (jsonb_typeof(micros) = 'object' and octet_length(micros::text) <= 2000),
  -- Misure casalinghe, es. [{"label": "1 cucchiaio", "grams": 10}]
  portions    jsonb not null default '[]' check (jsonb_typeof(portions) = 'array' and octet_length(portions::text) <= 2000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists idx_foods_source on public.foods (source, source_ref) where created_by is null;
create index if not exists idx_foods_created_by on public.foods (created_by);

-- `ingredients`: elenco di voci con alimento, grammi e valori copiati, come in nutrition_meal_items.
create table if not exists public.recipes (
  id           uuid primary key default gen_random_uuid(),
  created_by   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 1 and 120),
  instructions text check (char_length(instructions) <= 5000),
  servings     numeric(5,1) not null default 1 check (servings > 0 and servings <= 100),
  prep_min     integer check (prep_min between 1 and 1440),
  ingredients  jsonb not null default '[]' check (jsonb_typeof(ingredients) = 'array' and octet_length(ingredients::text) <= 50000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists idx_recipes_owner on public.recipes (created_by, updated_at desc);

-- `days` ha la stessa forma accettata da save_nutrition_plan, senza id.
create table if not exists public.nutrition_templates (
  id          uuid primary key default gen_random_uuid(),
  created_by  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 120),
  description text check (char_length(description) <= 5000),
  days        jsonb not null default '[]' check (jsonb_typeof(days) = 'array' and octet_length(days::text) <= 1000000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists idx_nutrition_templates_owner on public.nutrition_templates (created_by, updated_at desc);

-- -----------------------------------------------------------------------------
-- 2. Giornate e voci del piano
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.nutrition_day_kind as enum ('any', 'training', 'rest');
exception when duplicate_object then null; end $$;

-- Una giornata tipo si scrive una volta e vale per più giorni. Quale valga in una data lo
-- decide l'app (src/lib/dayType.ts): scelta dell'atleta, giorno della settimana, allenamento.
create table if not exists public.nutrition_days (
  id               uuid primary key default gen_random_uuid(),
  plan_id          uuid not null,
  athlete_id       uuid not null,
  position         integer not null default 0 check (position >= 0),
  name             text not null check (char_length(btrim(name)) between 1 and 80),
  kind             public.nutrition_day_kind not null default 'any',
  weekdays         smallint[] not null default '{}' check (weekdays <@ array[1,2,3,4,5,6,7]::smallint[]),
  workout_block_id uuid, -- giornata riservata a un preciso allenamento, es. "gambe"
  kcal_target      integer      check (kcal_target between 0 and 20000),
  protein_g        numeric(6,1) check (protein_g >= 0),
  carbs_g          numeric(6,1) check (carbs_g   >= 0),
  fat_g            numeric(6,1) check (fat_g     >= 0),
  fiber_g          numeric(6,1) check (fiber_g   >= 0),
  micro_targets    jsonb not null default '{}' check (jsonb_typeof(micro_targets) = 'object' and octet_length(micro_targets::text) <= 2000),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  created_by       uuid references auth.users(id) on delete set null,
  constraint nutrition_days_id_plan_unique unique (id, plan_id),
  constraint nutrition_days_id_athlete_unique unique (id, athlete_id),
  constraint nutrition_days_plan_fk foreign key (plan_id, athlete_id)
    references public.nutrition_plans (id, athlete_id) on delete cascade,
  constraint nutrition_days_block_fk foreign key (workout_block_id, athlete_id)
    references public.workout_blocks (id, athlete_id) on delete set null (workout_block_id)
);
create index if not exists idx_nutrition_days_plan on public.nutrition_days (plan_id, athlete_id);
create index if not exists idx_nutrition_days_athlete on public.nutrition_days (athlete_id);
create index if not exists idx_nutrition_days_block on public.nutrition_days (workout_block_id, athlete_id);
create index if not exists idx_nutrition_days_created_by on public.nutrition_days (created_by);

-- day_id NULL = pasto scritto con la versione precedente, che usa day_of_week.
alter table public.nutrition_meals
  add column if not exists day_id         uuid,
  add column if not exists alternative_to uuid,
  add column if not exists is_flexible    boolean not null default false,
  add column if not exists time_of_day    time,
  add column if not exists fiber_g        numeric(6,1) check (fiber_g >= 0);
do $$ begin
  alter table public.nutrition_meals add constraint nutrition_meals_id_plan_unique unique (id, plan_id);
exception when duplicate_object or duplicate_table then null; end $$;
do $$ begin
  alter table public.nutrition_meals add constraint nutrition_meals_id_athlete_unique unique (id, athlete_id);
exception when duplicate_object or duplicate_table then null; end $$;
do $$ begin
  alter table public.nutrition_meals add constraint nutrition_meals_day_fk foreign key (day_id, plan_id)
    references public.nutrition_days (id, plan_id) on delete cascade;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.nutrition_meals add constraint nutrition_meals_alternative_fk foreign key (alternative_to, plan_id)
    references public.nutrition_meals (id, plan_id) on delete cascade;
exception when duplicate_object then null; end $$;
create index if not exists idx_nutrition_meals_day on public.nutrition_meals (day_id, plan_id);
create index if not exists idx_nutrition_meals_alternative on public.nutrition_meals (alternative_to, plan_id);

-- I valori sono copiati dall'alimento: correggere il catalogo non cambia i piani già consegnati,
-- e l'atleta li legge senza accedere agli alimenti privati del nutrizionista.
create table if not exists public.nutrition_meal_items (
  id             uuid primary key default gen_random_uuid(),
  meal_id        uuid not null,
  athlete_id     uuid not null,
  position       integer not null default 0 check (position >= 0),
  alternative_to uuid, -- valorizzato = sostituto di quella voce
  food_id        uuid references public.foods(id) on delete set null,
  recipe_id      uuid references public.recipes(id) on delete set null,
  name           text not null check (char_length(btrim(name)) between 1 and 120),
  category       text check (char_length(category) <= 60),
  swap_group     text check (char_length(swap_group) <= 60),
  grams          numeric(6,1) not null check (grams > 0 and grams <= 5000),
  portion_label  text check (char_length(portion_label) <= 80),
  per_100        jsonb not null check (jsonb_typeof(per_100) = 'object' and octet_length(per_100::text) <= 3000),
  ingredients    jsonb check (jsonb_typeof(ingredients) = 'array' and octet_length(ingredients::text) <= 50000),
  swap_basis     text check (swap_basis in ('kcal', 'protein_g', 'carbs_g', 'fat_g')), -- NULL = automatico
  free_swap      boolean not null default false, -- l'atleta può scegliere un alimento dello stesso gruppo
  notes          text check (char_length(notes) <= 5000), -- per una ricetta, la preparazione
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  created_by     uuid references auth.users(id) on delete set null,
  constraint nutrition_meal_items_id_meal_unique unique (id, meal_id),
  constraint nutrition_meal_items_not_self check (alternative_to <> id),
  constraint nutrition_meal_items_meal_fk foreign key (meal_id, athlete_id)
    references public.nutrition_meals (id, athlete_id) on delete cascade,
  constraint nutrition_meal_items_alternative_fk foreign key (alternative_to, meal_id)
    references public.nutrition_meal_items (id, meal_id) on delete cascade
);
create index if not exists idx_nutrition_meal_items_meal on public.nutrition_meal_items (meal_id, athlete_id);
create index if not exists idx_nutrition_meal_items_athlete on public.nutrition_meal_items (athlete_id);
create index if not exists idx_nutrition_meal_items_alternative on public.nutrition_meal_items (alternative_to, meal_id);
create index if not exists idx_nutrition_meal_items_food on public.nutrition_meal_items (food_id);
create index if not exists idx_nutrition_meal_items_recipe on public.nutrition_meal_items (recipe_id);
create index if not exists idx_nutrition_meal_items_created_by on public.nutrition_meal_items (created_by);

-- -----------------------------------------------------------------------------
-- 3. Ciò che registra l'atleta
-- -----------------------------------------------------------------------------
-- Nome e valori sono copiati: lo storico resta anche se il nutrizionista cambia il piano.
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

-- La lista si ricalcola dal piano: qui restano solo le spunte e ciò che l'atleta aggiunge.
create table if not exists public.shopping_lists (
  id         uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  from_day   date not null,
  to_day     date not null,
  checked    text[] not null default '{}' check (cardinality(checked) <= 500),
  extras     jsonb not null default '[]' check (jsonb_typeof(extras) = 'array' and octet_length(extras::text) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  constraint shopping_lists_unique unique (athlete_id, from_day, to_day),
  constraint shopping_lists_period check (to_day >= from_day and to_day - from_day <= 31)
);
create index if not exists idx_shopping_lists_created_by on public.shopping_lists (created_by);

-- -----------------------------------------------------------------------------
-- 4. Permessi
-- -----------------------------------------------------------------------------
do $$
declare
  _t       text;
  _me      text := '(select auth.uid())';
  _work    text := '(select public.i_can_work())';
  _nutri   text := $p$athlete_id in (select public.my_athlete_ids('nutrition'))$p$;
  _consent text := '(select public.i_have_health_consent())';
  _parent  text;
  _rule    text;
begin
  foreach _t in array array['foods', 'recipes', 'nutrition_templates', 'nutrition_days', 'nutrition_meal_items',
    'nutrition_meal_logs', 'nutrition_day_choices', 'shopping_lists']
  loop
    execute format('drop trigger if exists trg_audit on public.%I', _t);
    execute format('create trigger trg_audit before insert or update on public.%I for each row execute function public.tg_audit()', _t);
    execute format('revoke all on public.%I from public, anon, authenticated', _t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', _t);
    execute format('grant all on public.%I to service_role', _t);
    execute format('alter table public.%I enable row level security', _t);
    execute format('drop policy if exists %I on public.%I', _t || '_select', _t);
    execute format('drop policy if exists %I on public.%I', _t || '_insert', _t);
    execute format('drop policy if exists %I on public.%I', _t || '_update', _t);
    execute format('drop policy if exists %I on public.%I', _t || '_delete', _t);
  end loop;

  foreach _t in array array['nutrition_days', 'nutrition_meal_items', 'nutrition_meal_logs', 'nutrition_day_choices', 'shopping_lists'] loop
    execute format('drop trigger if exists trg_forbid_athlete_change on public.%I', _t);
    execute format('create trigger trg_forbid_athlete_change before update on public.%I for each row execute function public.tg_forbid_athlete_change()', _t);
  end loop;

  -- Materiale del nutrizionista: privato, tranne il catalogo comune.
  foreach _t in array array['foods', 'recipes', 'nutrition_templates'] loop
    execute format('create policy %I on public.%I for select to authenticated using (created_by = %s%s)',
      _t || '_select', _t, _me, case when _t = 'foods' then ' or created_by is null' else '' end);
    execute format($p$create policy %I on public.%I for insert to authenticated
      with check (created_by = %s and public.has_role(%s, 'nutrizionista') and %s)$p$, _t || '_insert', _t, _me, _me, _work);
    execute format('create policy %I on public.%I for update to authenticated using (created_by = %s) with check (created_by = %s and %s)',
      _t || '_update', _t, _me, _me, _work);
    execute format('create policy %I on public.%I for delete to authenticated using (created_by = %s)', _t || '_delete', _t, _me);
  end loop;

  -- Figli del piano: li vede chi vede il piano, li scrive solo il nutrizionista.
  foreach _t in array array['nutrition_days', 'nutrition_meal_items'] loop
    _parent := case _t when 'nutrition_days' then 'public.nutrition_plans p where p.id = plan_id'
                       else 'public.nutrition_meals m join public.nutrition_plans p on p.id = m.plan_id where m.id = meal_id' end;
    _rule := format($p$%s and exists (select 1 from %s and p.owner = 'professional')$p$, _nutri, _parent);
    execute format('create policy %I on public.%I for select to authenticated
      using ((athlete_id = %s or athlete_id in (select public.my_athlete_ids())) and exists (select 1 from %s))', _t || '_select', _t, _me, _parent);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s and %s)', _t || '_insert', _t, _rule, _work);
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s and %s)', _t || '_update', _t, _rule, _rule, _work);
    execute format('create policy %I on public.%I for delete to authenticated using (%s)', _t || '_delete', _t, _rule);
  end loop;

  -- Dati dell'atleta: li scrive solo lui, con il consenso ai dati sanitari. Un pasto si può
  -- programmare in anticipo, ma non segnare come consumato (un giorno di margine per i fusi orari).
  foreach _t in array array['nutrition_meal_logs', 'nutrition_day_choices', 'shopping_lists'] loop
    _rule := format('athlete_id = %s and %s', _me, _consent) || case _t
      when 'nutrition_meal_logs' then $p$ and (status = 'planned' or day <= current_date + 1)
        and (meal_id is null or exists (select 1 from public.nutrition_meals m where m.id = meal_id))
        and (alternative_id is null or exists (select 1 from public.nutrition_meals m where m.id = alternative_id))$p$
      when 'nutrition_day_choices' then ' and exists (select 1 from public.nutrition_days d where d.id = day_id)'
      else '' end;
    execute format('create policy %I on public.%I for select to authenticated using (athlete_id = %s%s)', _t || '_select', _t, _me,
      case when _t = 'shopping_lists' then '' else ' or athlete_id in (select public.my_athlete_ids())' end);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)', _t || '_insert', _t, _rule);
    execute format('create policy %I on public.%I for update to authenticated using (athlete_id = %s) with check (%s)', _t || '_update', _t, _me, _rule);
    execute format('create policy %I on public.%I for delete to authenticated using (athlete_id = %s)', _t || '_delete', _t, _me);
  end loop;
end $$;

-- Fonte e proprietario di un alimento non li decide il client.
revoke insert, update on public.foods from authenticated;
grant insert (id, name, category, swap_group, kcal, protein_g, carbs_g, fat_g, fiber_g, micros, portions),
      update (name, category, swap_group, kcal, protein_g, carbs_g, fat_g, fiber_g, micros, portions)
  on public.foods to authenticated;

-- Il coach legge solo il piano attivo: bozze e piani archiviati restano tra nutrizionista e atleta.
-- Pasti, giornate e voci seguono, perché le loro policy passano da qui.
drop policy if exists nutrition_plans_select on public.nutrition_plans;
create policy nutrition_plans_select on public.nutrition_plans for select to authenticated using (
  (athlete_id = (select auth.uid()) and (owner = 'athlete' or status <> 'draft'))
  or (athlete_id in (select public.my_athlete_ids('nutrition')) and (owner = 'professional' or status <> 'draft'))
  or (athlete_id in (select public.my_athlete_ids('coaching')) and status = 'active'));

-- -----------------------------------------------------------------------------
-- 5. Salvataggio
-- -----------------------------------------------------------------------------
-- Con "days" salva il piano strutturato: gli id li genera l'app e restano gli stessi, così
-- l'aderenza non perde i pasti. Senza "days" si comporta come prima: serve al sito già online.
--   days[] > meals[] (> alternatives[]) > items[] (> swaps[])
create or replace function public.save_nutrition_plan(_athlete_id uuid, _plan jsonb)
returns uuid language plpgsql set search_path = ''
as $$
declare
  _id    uuid := nullif(_plan ->> 'id', '')::uuid;
  _days  jsonb := coalesce(_plan -> 'days', '[]'::jsonb);
  _meals jsonb;
  _items jsonb;
  _n     bigint;
begin
  if octet_length(_plan::text) > 3000000 then
    raise exception 'Il piano è troppo grande.' using errcode = '22023';
  end if;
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
  end if;

  if not _plan ? 'days' then
    if exists (select 1 from public.nutrition_days where plan_id = _id) then
      raise exception 'Questo piano è stato scritto con una versione più recente: ricarica la pagina.';
    end if;
    delete from public.nutrition_meals where plan_id = _id;
    insert into public.nutrition_meals
      (plan_id, athlete_id, position, day_of_week, meal_type, name, description, notes, kcal, protein_g, carbs_g, fat_g)
    select _id, _athlete_id, (t.n - 1)::int, (t.v ->> 'day_of_week')::smallint,
           coalesce(t.v ->> 'meal_type', 'other')::public.meal_type, t.v ->> 'name', t.v ->> 'description', t.v ->> 'notes',
           (t.v ->> 'kcal')::int, (t.v ->> 'protein_g')::numeric, (t.v ->> 'carbs_g')::numeric, (t.v ->> 'fat_g')::numeric
    from jsonb_array_elements(coalesce(_plan -> 'meals', '[]'::jsonb)) with ordinality as t(v, n);
    return _id;
  end if;

  if exists (select 1 from jsonb_array_elements(_days) d, jsonb_array_elements_text(coalesce(d -> 'weekdays', '[]')) w
             group by w having count(*) > 1) then
    raise exception 'Un giorno della settimana può avere una sola giornata.' using errcode = '22023';
  end if;

  -- Albero appiattito: pasti con le alternative, voci con i sostituti.
  select coalesce(jsonb_agg(x.v || jsonb_build_object('day_id', d.v ->> 'id', 'alternative_to', x.alt, 'position', x.n - 1)), '[]')
    into _meals
  from jsonb_array_elements(_days) as d(v),
    lateral (select m.v, null::text as alt, m.n
             from jsonb_array_elements(coalesce(d.v -> 'meals', '[]')) with ordinality as m(v, n)
             union all
             select a.v, m.v ->> 'id', a.n
             from jsonb_array_elements(coalesce(d.v -> 'meals', '[]')) as m(v),
               jsonb_array_elements(coalesce(m.v -> 'alternatives', '[]')) with ordinality as a(v, n)) as x;
  select coalesce(jsonb_agg(x.v || jsonb_build_object('meal_id', m.v ->> 'id', 'alternative_to', x.alt, 'position', x.n - 1)), '[]')
    into _items
  from jsonb_array_elements(_meals) as m(v),
    lateral (select i.v, null::text as alt, i.n
             from jsonb_array_elements(coalesce(m.v -> 'items', '[]')) with ordinality as i(v, n)
             union all
             select s.v, i.v ->> 'id', s.n
             from jsonb_array_elements(coalesce(m.v -> 'items', '[]')) as i(v),
               jsonb_array_elements(coalesce(i.v -> 'swaps', '[]')) with ordinality as s(v, n)) as x;

  insert into public.nutrition_days as e
    (id, plan_id, athlete_id, position, name, kind, weekdays, workout_block_id, kcal_target, protein_g, carbs_g, fat_g, fiber_g, micro_targets)
  select (t.v ->> 'id')::uuid, _id, _athlete_id, (t.n - 1)::int, t.v ->> 'name',
         coalesce(t.v ->> 'kind', 'any')::public.nutrition_day_kind,
         array(select w::smallint from jsonb_array_elements_text(coalesce(t.v -> 'weekdays', '[]')) as w),
         (t.v ->> 'workout_block_id')::uuid, (t.v ->> 'kcal_target')::int, (t.v ->> 'protein_g')::numeric,
         (t.v ->> 'carbs_g')::numeric, (t.v ->> 'fat_g')::numeric, (t.v ->> 'fiber_g')::numeric,
         coalesce(t.v -> 'micro_targets', '{}')
  from jsonb_array_elements(_days) with ordinality as t(v, n)
  on conflict (id) do update
    set position = excluded.position, name = excluded.name, kind = excluded.kind, weekdays = excluded.weekdays,
        workout_block_id = excluded.workout_block_id, kcal_target = excluded.kcal_target, protein_g = excluded.protein_g,
        carbs_g = excluded.carbs_g, fat_g = excluded.fat_g, fiber_g = excluded.fiber_g, micro_targets = excluded.micro_targets
    where e.plan_id = excluded.plan_id;
  get diagnostics _n = row_count;
  if _n <> jsonb_array_length(_days) then
    raise exception 'day does not belong to this plan' using errcode = '42501';
  end if;

  insert into public.nutrition_meals as e
    (id, plan_id, athlete_id, day_id, alternative_to, position, meal_type, name, description, notes, is_flexible, time_of_day,
     kcal, protein_g, carbs_g, fat_g, fiber_g)
  select (v ->> 'id')::uuid, _id, _athlete_id, (v ->> 'day_id')::uuid, (v ->> 'alternative_to')::uuid, (v ->> 'position')::int,
         coalesce(v ->> 'meal_type', 'other')::public.meal_type, v ->> 'name', v ->> 'description', v ->> 'notes',
         coalesce((v ->> 'is_flexible')::boolean, false), (v ->> 'time_of_day')::time, (v ->> 'kcal')::int,
         (v ->> 'protein_g')::numeric, (v ->> 'carbs_g')::numeric, (v ->> 'fat_g')::numeric, (v ->> 'fiber_g')::numeric
  from jsonb_array_elements(_meals) as t(v)
  on conflict (id) do update
    set day_id = excluded.day_id, alternative_to = excluded.alternative_to, position = excluded.position, day_of_week = null,
        meal_type = excluded.meal_type, name = excluded.name, description = excluded.description, notes = excluded.notes,
        is_flexible = excluded.is_flexible, time_of_day = excluded.time_of_day, kcal = excluded.kcal, protein_g = excluded.protein_g,
        carbs_g = excluded.carbs_g, fat_g = excluded.fat_g, fiber_g = excluded.fiber_g
    where e.plan_id = excluded.plan_id;
  get diagnostics _n = row_count;
  if _n <> jsonb_array_length(_meals) then
    raise exception 'meal does not belong to this plan' using errcode = '42501';
  end if;

  -- Prima di spostare le voci: un sostituto tolto resterebbe legato a una voce che ha cambiato pasto.
  delete from public.nutrition_meal_items e using public.nutrition_meals m
   where m.id = e.meal_id and m.plan_id = _id
     and e.id not in (select (v ->> 'id')::uuid from jsonb_array_elements(_items) as t(v));

  -- Alimento o ricetta eliminati nel frattempo, o altrui, non bloccano il salvataggio: i valori sono copiati.
  insert into public.nutrition_meal_items as e
    (id, meal_id, athlete_id, position, alternative_to, food_id, recipe_id, name, category, swap_group, grams, portion_label,
     per_100, ingredients, swap_basis, free_swap, notes)
  select (v ->> 'id')::uuid, (v ->> 'meal_id')::uuid, _athlete_id, (v ->> 'position')::int, (v ->> 'alternative_to')::uuid,
         (select f.id from public.foods f where f.id = (v ->> 'food_id')::uuid),
         (select r.id from public.recipes r where r.id = (v ->> 'recipe_id')::uuid),
         v ->> 'name', v ->> 'category', v ->> 'swap_group', (v ->> 'grams')::numeric, v ->> 'portion_label', v -> 'per_100',
         nullif(v -> 'ingredients', 'null'), v ->> 'swap_basis', coalesce((v ->> 'free_swap')::boolean, false), v ->> 'notes'
  from jsonb_array_elements(_items) as t(v)
  on conflict (id) do update
    set meal_id = excluded.meal_id, position = excluded.position, alternative_to = excluded.alternative_to, food_id = excluded.food_id,
        recipe_id = excluded.recipe_id, name = excluded.name, category = excluded.category, swap_group = excluded.swap_group,
        grams = excluded.grams, portion_label = excluded.portion_label, per_100 = excluded.per_100, ingredients = excluded.ingredients,
        swap_basis = excluded.swap_basis, free_swap = excluded.free_swap, notes = excluded.notes
    where exists (select 1 from public.nutrition_meals m where m.id = e.meal_id and m.plan_id = _id);
  get diagnostics _n = row_count;
  if _n <> jsonb_array_length(_items) then
    raise exception 'item does not belong to this plan' using errcode = '42501';
  end if;

  -- Pasti e giornate si tolgono per ultimi: una voce spostata ha già il pasto nuovo.
  delete from public.nutrition_meals where plan_id = _id
     and id not in (select (v ->> 'id')::uuid from jsonb_array_elements(_meals) as t(v));
  delete from public.nutrition_days where plan_id = _id
     and id not in (select (v ->> 'id')::uuid from jsonb_array_elements(_days) as t(v));
  return _id;
end $$;

-- -----------------------------------------------------------------------------
-- 6. Copia dei dati: come in 20261217180000, più le tabelle nuove
-- -----------------------------------------------------------------------------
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
