-- =============================================================================
-- Movera Pro Coach - Questionari di anamnesi: li prepara il professionista, li compila l'atleta.
-- Richiede: 20261223170000. Idempotente.
-- Per tornare indietro: supabase/rollback/20261224100000_questionnaires.down.sql
--
-- Le domande si copiano nel questionario inviato: cambiando il modello, quelle a cui
-- l'atleta ha già risposto restano com'erano.
-- questions: [{"id": "...", "kind": "section|text|long|number|date|yesno|choice|multi|scale",
--   "label": "...", "help": "..."|null, "required": bool, "options": ["..."], "unit": "kg"|null,
--   "detail": "Quale?"|null}]
-- answers: {"<id>": "testo" | 12 | ["a", "b"] | {"yes": true, "detail": "..."}}
-- =============================================================================

create or replace function public.valid_questions(_q jsonb)
returns boolean language plpgsql immutable set search_path = ''
as $$
declare
  _i    jsonb;
  _kind text;
begin
  if jsonb_typeof(_q) is distinct from 'array' or jsonb_array_length(_q) not between 1 and 100
    or pg_column_size(_q) > 100000 then
    return false;
  end if;
  for _i in select value from jsonb_array_elements(_q) loop
    _kind := coalesce(_i ->> 'kind', '');
    if coalesce(_i ->> 'id', '') !~ '^[a-z0-9-]{1,40}$'
      or _kind not in ('section', 'text', 'long', 'number', 'date', 'yesno', 'choice', 'multi', 'scale')
      or coalesce(char_length(btrim(_i ->> 'label')), 0) not between 1 and 300
      or coalesce(char_length(_i ->> 'help'), 0) > 300
      or coalesce(char_length(_i ->> 'unit'), 0) > 20
      or coalesce(char_length(_i ->> 'detail'), 0) > 200
      or coalesce(jsonb_typeof(_i -> 'required'), 'boolean') <> 'boolean' then
      return false;
    end if;
    if _kind in ('choice', 'multi') and (
      jsonb_typeof(_i -> 'options') is distinct from 'array'
      or jsonb_array_length(_i -> 'options') not between 2 and 20
      or (select count(distinct o) <> count(*) or bool_or(jsonb_typeof(o) <> 'string' or char_length(btrim(o #>> '{}')) not between 1 and 120)
          from jsonb_array_elements(_i -> 'options') as t(o))) then
      return false;
    end if;
  end loop;
  -- Almeno una domanda vera, e nessun id ripetuto: le risposte si perderebbero.
  return (select count(*) = count(distinct e ->> 'id') and bool_or(e ->> 'kind' <> 'section') from jsonb_array_elements(_q) as t(e));
exception when others then
  return false;
end $$;
revoke execute on function public.valid_questions(jsonb) from public, anon;
grant execute on function public.valid_questions(jsonb) to authenticated, service_role;

create table if not exists public.questionnaire_templates (
  id         uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  type       public.assignment_type not null,
  title      text not null check (char_length(btrim(title)) between 1 and 120),
  intro      text check (char_length(intro) <= 1000),
  questions  jsonb not null check (public.valid_questions(questions)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_questionnaire_templates_owner on public.questionnaire_templates (created_by, type);
drop trigger if exists trg_updated_at on public.questionnaire_templates;
create trigger trg_updated_at before update on public.questionnaire_templates
  for each row execute function public.set_updated_at();

create table if not exists public.questionnaires (
  id              uuid primary key default gen_random_uuid(),
  athlete_id      uuid not null references public.profiles(id) on delete cascade,
  -- Se il professionista elimina l'account, le risposte restano all'atleta.
  professional_id uuid default auth.uid() references public.profiles(id) on delete set null,
  type            public.assignment_type not null,
  title           text not null check (char_length(btrim(title)) between 1 and 120),
  intro           text check (char_length(intro) <= 1000),
  questions       jsonb not null check (public.valid_questions(questions)),
  answers         jsonb not null default '{}',
  created_at      timestamptz not null default now(),
  submitted_at    timestamptz
);
create index if not exists idx_questionnaires_athlete on public.questionnaires (athlete_id, created_at desc);
create index if not exists idx_questionnaires_professional on public.questionnaires (professional_id);
-- Lo stesso questionario non si manda due volte finché non è compilato.
create unique index if not exists uq_questionnaires_waiting
  on public.questionnaires (professional_id, athlete_id, type, title) where submitted_at is null;

revoke all on public.questionnaire_templates, public.questionnaires from public, anon, authenticated;
grant select, delete, insert (type, title, intro, questions), update (title, intro, questions)
  on public.questionnaire_templates to authenticated;
-- Nessuna modifica diretta: le risposte passano da submit_questionnaire.
grant select, delete, insert (athlete_id, type, title, intro, questions) on public.questionnaires to authenticated;
grant all on public.questionnaire_templates, public.questionnaires to service_role;
alter table public.questionnaire_templates enable row level security;
alter table public.questionnaires enable row level security;

drop policy if exists questionnaire_templates_select on public.questionnaire_templates;
create policy questionnaire_templates_select on public.questionnaire_templates for select to authenticated
  using (created_by = (select auth.uid()));
drop policy if exists questionnaire_templates_insert on public.questionnaire_templates;
create policy questionnaire_templates_insert on public.questionnaire_templates for insert to authenticated
  with check (created_by = (select auth.uid()) and case type
    when 'coaching' then (select public.has_role((select auth.uid()), 'coach'))
    else (select public.has_role((select auth.uid()), 'nutrizionista')) end);
drop policy if exists questionnaire_templates_update on public.questionnaire_templates;
create policy questionnaire_templates_update on public.questionnaire_templates for update to authenticated
  using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));
drop policy if exists questionnaire_templates_delete on public.questionnaire_templates;
create policy questionnaire_templates_delete on public.questionnaire_templates for delete to authenticated
  using (created_by = (select auth.uid()));

-- Le risposte le leggono l'atleta e chi ha mandato il questionario, finché lo segue in quel ruolo.
drop policy if exists questionnaires_select on public.questionnaires;
create policy questionnaires_select on public.questionnaires for select to authenticated
  using (athlete_id = (select auth.uid()) or (professional_id = (select auth.uid()) and (
    (type = 'coaching' and athlete_id in (select public.my_athlete_ids('coaching')))
    or (type = 'nutrition' and athlete_id in (select public.my_athlete_ids('nutrition'))))));
drop policy if exists questionnaires_insert on public.questionnaires;
create policy questionnaires_insert on public.questionnaires for insert to authenticated
  with check (professional_id = (select auth.uid()) and (
    (type = 'coaching' and athlete_id in (select public.my_athlete_ids('coaching')))
    or (type = 'nutrition' and athlete_id in (select public.my_athlete_ids('nutrition')))));
-- Il professionista ritira solo ciò che non è ancora compilato; l'atleta elimina i propri dati quando vuole.
drop policy if exists questionnaires_delete on public.questionnaires;
create policy questionnaires_delete on public.questionnaires for delete to authenticated
  using (athlete_id = (select auth.uid()) or (professional_id = (select auth.uid()) and submitted_at is null));

-- Senza abbonamento: sola lettura.
do $$
declare
  _t text;
begin
  foreach _t in array array['questionnaire_templates', 'questionnaires'] loop
    execute format('drop policy if exists billing_insert on public.%I', _t);
    execute format('create policy billing_insert on public.%I as restrictive for insert to authenticated with check ((select public.i_can_work()))', _t);
  end loop;
end $$;
drop policy if exists billing_update on public.questionnaire_templates;
create policy billing_update on public.questionnaire_templates as restrictive for update to authenticated
  using (true) with check ((select public.i_can_work()));

-- Tiene solo le risposte alle domande presenti, e controlla che abbiano la forma giusta.
create or replace function public.check_answers(_questions jsonb, _answers jsonb)
returns jsonb language plpgsql immutable set search_path = ''
as $$
declare
  _q   jsonb;
  _v   jsonb;
  _t   text;
  _ok  boolean;
  _out jsonb := '{}';
begin
  if jsonb_typeof(_answers) is distinct from 'object' then
    raise exception 'Risposte non valide.';
  end if;
  for _q in select value from jsonb_array_elements(_questions) loop
    continue when _q ->> 'kind' = 'section';
    _v := _answers -> (_q ->> 'id');
    _t := jsonb_typeof(_v);
    if _v is null or _t = 'null' or (_t = 'string' and btrim(_v #>> '{}') = '') or _v = '[]' then
      if coalesce((_q ->> 'required')::boolean, false) then
        raise exception 'Manca una risposta: %', _q ->> 'label';
      end if;
      continue;
    end if;
    begin
      _ok := case _q ->> 'kind'
        when 'text' then _t = 'string' and char_length(_v #>> '{}') <= 300
        when 'long' then _t = 'string' and char_length(_v #>> '{}') <= 3000
        when 'number' then _t = 'number' and (_v #>> '{}')::numeric between 0 and 1000000
        when 'scale' then _t = 'number' and (_v #>> '{}')::numeric in (1, 2, 3, 4, 5, 6, 7, 8, 9, 10)
        when 'date' then _t = 'string' and _v #>> '{}' ~ '^\d{4}-\d{2}-\d{2}$' and (_v #>> '{}')::date is not null
        when 'choice' then _t = 'string' and _q -> 'options' @> jsonb_build_array(_v)
        when 'multi' then _t = 'array' and _q -> 'options' @> _v and jsonb_array_length(_v) <= jsonb_array_length(_q -> 'options')
        when 'yesno' then _t = 'object' and jsonb_typeof(_v -> 'yes') = 'boolean'
          and coalesce(jsonb_typeof(_v -> 'detail'), 'string') = 'string' and coalesce(char_length(_v ->> 'detail'), 0) <= 1000
        else false end;
    exception when others then
      _ok := false;
    end;
    if _ok is not true then
      raise exception 'Risposta non valida: %', _q ->> 'label';
    end if;
    if _t = 'object' then
      _v := jsonb_strip_nulls(jsonb_build_object('yes', _v -> 'yes', 'detail', nullif(btrim(_v ->> 'detail'), '')));
    end if;
    _out := _out || jsonb_build_object(_q ->> 'id', _v);
  end loop;
  return _out;
end $$;

-- La prima volta lo invia, le successive corregge le risposte. In tutti e due i casi avvisa chi l'ha mandato.
create or replace function public.submit_questionnaire(_id uuid, _answers jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _uid uuid := (select auth.uid());
  _r   public.questionnaires;
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  select * into _r from public.questionnaires where id = _id and athlete_id = _uid for update;
  if not found then
    raise exception 'Questionario non trovato: potrebbe essere stato ritirato.';
  end if;
  if not public.i_have_health_consent() then
    raise exception 'Serve il consenso al trattamento dei dati sanitari.';
  end if;
  update public.questionnaires set answers = public.check_answers(_r.questions, _answers), submitted_at = now() where id = _id;
  if exists (select 1 from public.athlete_assignments a where a.athlete_id = _uid and a.professional_id = _r.professional_id
             and a.assignment_type = _r.type and a.status = 'active') then
    perform public.notify_user(_r.professional_id, 'questionnaire.submitted', _id, _r.title);
  end if;
end $$;

create or replace function public.tg_notify_questionnaire()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform public.notify_user(new.athlete_id, 'questionnaire.sent', new.id, new.title);
  return null;
end $$;
drop trigger if exists trg_notify on public.questionnaires;
create trigger trg_notify after insert on public.questionnaires
  for each row execute function public.tg_notify_questionnaire();

revoke execute on function public.check_answers(jsonb, jsonb), public.tg_notify_questionnaire(),
  public.submit_questionnaire(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.submit_questionnaire(uuid, jsonb) to authenticated;

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'workout.activated', 'nutrition.activated', 'schedule.updated',
  'appointment.created', 'appointment.updated', 'appointment.cancelled',
  'questionnaire.sent', 'questionnaire.submitted'));

-- Copia dei propri dati: come prima, più i questionari.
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
      ('questionnaires', 'athlete_id'), ('questionnaire_templates', 'created_by'),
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
