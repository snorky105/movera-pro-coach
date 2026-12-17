-- =============================================================================
-- Movera Pro Coach - Consenso esplicito ai dati sanitari (art. 9.2.a GDPR).
-- Richiede: 20261216280000. Idempotente.
--
-- Senza consenso valido l'atleta non può inserire dati sanitari e i professionisti non
-- leggono né scrivono nulla su di lui. L'atleta può sempre leggere, scaricare ed
-- eliminare ciò che ha già inserito.
-- =============================================================================

-- Una riga per ogni consenso dato: resta come prova anche dopo la revoca.
create table if not exists public.health_consents (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  version      text not null,
  granted_at   timestamptz not null default now(),
  withdrawn_at timestamptz
);
create unique index if not exists uq_health_consents_open on public.health_consents (user_id) where withdrawn_at is null;
create index if not exists idx_health_consents_user on public.health_consents (user_id);

alter table public.health_consents enable row level security;
revoke all on public.health_consents from public, anon, authenticated;
grant select on public.health_consents to authenticated;
grant all on public.health_consents to service_role;
drop policy if exists health_consents_select_own on public.health_consents;
create policy health_consents_select_own on public.health_consents
  for select to authenticated using (user_id = (select auth.uid()));

-- Versione dell'informativa. Cambiarla (qui e in src/lib/consent.ts) richiede a tutti un nuovo consenso.
create or replace function public.health_consent_version()
returns text language sql immutable set search_path = '' as $$ select '2026-12-17'::text $$;
revoke execute on function public.health_consent_version() from public, anon, authenticated;

create or replace function public.i_have_health_consent()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.health_consents
                 where user_id = (select auth.uid()) and withdrawn_at is null
                   and version = public.health_consent_version())
$$;

-- _version è quella mostrata a schermo: una pagina vecchia non può far accettare il testo nuovo.
create or replace function public.grant_health_consent(_version text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _uid uuid := (select auth.uid());
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if _version is distinct from public.health_consent_version() then
    raise exception 'L''informativa è stata aggiornata: ricarica la pagina.';
  end if;
  update public.health_consents set withdrawn_at = now()
   where user_id = _uid and withdrawn_at is null and version <> _version;
  insert into public.health_consents (user_id, version) values (_uid, _version)
  on conflict (user_id) where withdrawn_at is null do nothing;
end $$;

create or replace function public.withdraw_health_consent()
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  update public.health_consents set withdrawn_at = now()
   where user_id = (select auth.uid()) and withdrawn_at is null;
end $$;

-- Atleti collegati, a prescindere dal consenso: serve solo a mostrarne il nome.
create or replace function public.my_linked_athlete_ids(_type public.assignment_type default null)
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select aa.athlete_id
  from public.athlete_assignments aa
  where aa.professional_id = (select auth.uid())
    and aa.status = 'active'
    and (_type is null or aa.assignment_type = _type)
    and exists (
      select 1 from public.user_roles ur
      where ur.user_id = aa.professional_id
        and ur.role = case aa.assignment_type
                        when 'coaching' then 'coach'::public.app_role
                        else 'nutrizionista'::public.app_role
                      end
    )
$$;

-- Da qui passano tutte le policy dei professionisti, tabelle e file: basta un solo punto.
create or replace function public.my_athlete_ids(_type public.assignment_type default null)
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select l.id
  from public.my_linked_athlete_ids(_type) as l(id)
  where exists (select 1 from public.health_consents c
                where c.user_id = l.id and c.withdrawn_at is null
                  and c.version = public.health_consent_version())
$$;

create or replace function public.my_athletes_without_consent()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select distinct l.id from public.my_linked_athlete_ids() as l(id)
  where l.id not in (select public.my_athlete_ids())
$$;

revoke execute on function public.i_have_health_consent(), public.grant_health_consent(text),
  public.withdraw_health_consent(), public.my_linked_athlete_ids(public.assignment_type),
  public.my_athletes_without_consent() from public, anon;
grant execute on function public.i_have_health_consent(), public.grant_health_consent(text),
  public.withdraw_health_consent(), public.my_linked_athlete_ids(public.assignment_type),
  public.my_athletes_without_consent() to authenticated;

drop policy if exists profiles_select_linked on public.profiles;
create policy profiles_select_linked on public.profiles for select to authenticated
  using (id in (select public.my_linked_athlete_ids()) or id in (select public.my_professional_ids()));

-- Ciò che l'atleta scrive su di sé. RESTRICTIVE: si somma alle policy esistenti.
do $$
declare
  _t    text;
  _cond text := 'athlete_id is distinct from (select auth.uid()) or (select public.i_have_health_consent())';
begin
  foreach _t in array array['check_ins', 'body_measurements', 'journal_entries', 'food_diary_entries',
    'workout_plans', 'workout_blocks', 'workout_exercises', 'workout_set_logs', 'planned_workouts', 'wearable_connections']
  loop
    execute format('drop policy if exists health_consent_insert on public.%I', _t);
    execute format('create policy health_consent_insert on public.%I as restrictive for insert to authenticated with check (%s)', _t, _cond);
    execute format('drop policy if exists health_consent_update on public.%I', _t);
    execute format('create policy health_consent_update on public.%I as restrictive for update to authenticated using (true) with check (%s)', _t, _cond);
  end loop;

  if to_regclass('storage.objects') is not null then
    _cond := 'bucket_id <> ''progress-photos'' or (select public.i_have_health_consent())';
    execute 'drop policy if exists health_consent_insert on storage.objects';
    execute format('create policy health_consent_insert on storage.objects as restrictive for insert to authenticated with check (%s)', _cond);
    execute 'drop policy if exists health_consent_update on storage.objects';
    execute format('create policy health_consent_update on storage.objects as restrictive for update to authenticated using (true) with check (%s)', _cond);
  end if;
end $$;

-- La copia dei dati comprende i consensi. Per il resto è uguale alla versione precedente.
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
      ('athlete_assignments', 'athlete_id'), ('athlete_assignments', 'professional_id'),
      ('assignment_invitations', 'professional_id'),
      ('check_ins', 'athlete_id'), ('body_measurements', 'athlete_id'), ('journal_entries', 'athlete_id'),
      ('food_diary_entries', 'athlete_id'), ('workout_plans', 'athlete_id'), ('workout_blocks', 'athlete_id'),
      ('workout_exercises', 'athlete_id'), ('workout_set_logs', 'athlete_id'), ('nutrition_plans', 'athlete_id'),
      ('nutrition_meals', 'athlete_id'), ('nutrition_anamnesis', 'athlete_id'),
      ('custom_exercises', 'user_id'), ('workout_templates', 'created_by'),
      ('planned_workouts', 'athlete_id'), ('appointments', 'athlete_id'), ('appointments', 'professional_id'),
      ('notifications', 'user_id'),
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
