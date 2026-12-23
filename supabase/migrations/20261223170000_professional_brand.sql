-- =============================================================================
-- Movera Pro Coach - Marchio del professionista: nome, colore e logo su PDF e app dell'atleta.
-- Richiede: 20261223160000. Idempotente.
-- Per tornare indietro: supabase/rollback/20261223170000_professional_brand.down.sql
--
-- Il logo sta nel bucket `avatars`, nella cartella di chi lo carica: permessi ed
-- eliminazione dell'account sono già gestiti lì.
-- =============================================================================

create table if not exists public.professional_brands (
  user_id    uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  name       text check (char_length(btrim(name)) between 1 and 60),
  color      text check (color ~ '^#[0-9a-f]{6}$'),
  -- Percorso nel bucket, mai un indirizzo: lo carica il browser dell'atleta.
  logo_path  text,
  updated_at timestamptz not null default now(),
  constraint professional_brands_logo check (logo_path ~ ('^' || user_id::text || '/[a-z0-9-]{1,60}$'))
);
drop trigger if exists trg_updated_at on public.professional_brands;
create trigger trg_updated_at before update on public.professional_brands
  for each row execute function public.set_updated_at();
revoke all on public.professional_brands from public, anon, authenticated;
grant select, insert, update on public.professional_brands to authenticated;
grant all on public.professional_brands to service_role;
alter table public.professional_brands enable row level security;

drop policy if exists professional_brands_select on public.professional_brands;
create policy professional_brands_select on public.professional_brands for select to authenticated
  using (user_id = (select auth.uid()) or user_id in (
    select a.professional_id from public.athlete_assignments a
    where a.athlete_id = (select auth.uid()) and a.status = 'active'));
drop policy if exists professional_brands_insert on public.professional_brands;
create policy professional_brands_insert on public.professional_brands for insert to authenticated
  with check (user_id = (select auth.uid()) and (
    (select public.has_role((select auth.uid()), 'coach')) or (select public.has_role((select auth.uid()), 'nutrizionista'))));
drop policy if exists professional_brands_update on public.professional_brands;
create policy professional_brands_update on public.professional_brands for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Copia dei propri dati: come prima, più le tabelle nuove.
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
      ('nutrition_meal_items', 'athlete_id'), ('shopping_lists', 'athlete_id'), ('nutrition_anamnesis', 'athlete_id'),
      ('foods', 'created_by'), ('recipes', 'created_by'), ('nutrition_templates', 'created_by'),
      ('custom_exercises', 'user_id'), ('workout_templates', 'created_by'),
      ('planned_workouts', 'athlete_id'), ('appointments', 'athlete_id'), ('appointments', 'professional_id'),
      ('notifications', 'user_id'),
      ('macrocycles', 'athlete_id'), ('volume_settings', 'user_id'), ('professional_brands', 'user_id'),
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
