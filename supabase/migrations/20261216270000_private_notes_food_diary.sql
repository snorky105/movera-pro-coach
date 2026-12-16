-- =============================================================================
-- Movera Pro Coach - Note private dei professionisti e diario alimentare.
-- Richiede: 20261216120000, 20261216260000. Idempotente.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Note: le legge solo chi le ha scritte, finché segue l'atleta
-- -----------------------------------------------------------------------------
-- Prima bastava un assegnamento attivo dello stesso tipo: chi subentrava a un collega
-- ne avrebbe letto le note. Se l'autore elimina l'account le note vanno con lui,
-- perché nessun altro potrebbe più leggerle.
do $$
declare
  r record;
  _mine text;
begin
  for r in select * from (values ('coaching_notes', 'coaching'), ('nutrition_notes', 'nutrition')) as v(t, ty) loop
    _mine := format('created_by = (select auth.uid()) and athlete_id in (select public.my_athlete_ids(%L))', r.ty);
    execute format('drop policy if exists %I on public.%I', r.t || '_select', r.t);
    execute format('create policy %I on public.%I for select to authenticated using (%s)', r.t || '_select', r.t, _mine);
    execute format('drop policy if exists %I on public.%I', r.t || '_insert', r.t);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)', r.t || '_insert', r.t, _mine);
    execute format('drop policy if exists %I on public.%I', r.t || '_update', r.t);
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)',
      r.t || '_update', r.t, _mine, _mine);
    execute format('drop policy if exists %I on public.%I', r.t || '_delete', r.t);
    execute format('create policy %I on public.%I for delete to authenticated using (%s)', r.t || '_delete', r.t, _mine);

    execute format('alter table public.%I drop constraint if exists %I', r.t, r.t || '_created_by_fkey');
    execute format('alter table public.%I add constraint %I foreign key (created_by) references auth.users(id) on delete cascade',
      r.t, r.t || '_created_by_fkey');
    execute format('create index if not exists %I on public.%I (created_by)', 'idx_' || r.t || '_created_by', r.t);

    -- NOT VALID: vale per le righe nuove, senza bloccarsi su eventuali righe esistenti.
    execute format('alter table public.%I drop constraint if exists %I', r.t, r.t || '_content_length');
    execute format('alter table public.%I add constraint %I check (char_length(btrim(content)) between 1 and 5000) not valid',
      r.t, r.t || '_content_length');
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 2. Diario alimentare: le policy esistono già (scrive l'atleta, leggono i suoi
--    professionisti attivi); mancavano i limiti sul testo
-- -----------------------------------------------------------------------------
alter table public.food_diary_entries drop constraint if exists food_diary_entries_description_length;
alter table public.food_diary_entries add constraint food_diary_entries_description_length
  check (char_length(btrim(description)) between 1 and 1000) not valid;

-- -----------------------------------------------------------------------------
-- 3. Copia dei dati: come in 20261216260000, più le note scritte da chi la chiede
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
      ('profiles', 'id'), ('user_roles', 'user_id'), ('professional_profiles', 'user_id'),
      ('athlete_assignments', 'athlete_id'), ('athlete_assignments', 'professional_id'),
      ('assignment_invitations', 'professional_id'),
      ('check_ins', 'athlete_id'), ('body_measurements', 'athlete_id'), ('journal_entries', 'athlete_id'),
      ('food_diary_entries', 'athlete_id'), ('workout_plans', 'athlete_id'), ('workout_blocks', 'athlete_id'),
      ('workout_exercises', 'athlete_id'), ('workout_set_logs', 'athlete_id'), ('nutrition_plans', 'athlete_id'),
      ('nutrition_meals', 'athlete_id'), ('nutrition_anamnesis', 'athlete_id'),
      ('custom_exercises', 'user_id'), ('workout_templates', 'created_by'),
      ('coaching_notes', 'created_by'), ('nutrition_notes', 'created_by'), ('athletes', 'coach_id'), ('athlete_daily_logs', 'coach_id')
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
