-- =============================================================================
-- Movera Pro Coach - Vetrina dei professionisti, sponsorizzazioni e richieste
-- di collaborazione inviate dagli atleti.
-- Richiede: 20261216120000, 20261216140000, 20261216160000. Idempotente.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Profili in vetrina
-- -----------------------------------------------------------------------------
create table if not exists public.professional_profiles (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles(id) on delete cascade,
  role_type       public.app_role not null,
  display_name    text not null,
  avatar_url      text,
  headline        text,
  bio             text,
  specialties     text[] not null default '{}',
  city            text,
  works_online    boolean not null default true,
  is_listed       boolean not null default false,
  is_sponsored    boolean not null default false,
  sponsored_until timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint professional_profiles_unique unique (user_id, role_type),
  constraint professional_profiles_role check (role_type in ('coach', 'nutrizionista')),
  constraint professional_profiles_name check (char_length(btrim(display_name)) between 1 and 80),
  -- Solo https: l'immagine viene caricata dal browser di altri utenti.
  constraint professional_profiles_avatar check (avatar_url ~ '^https://' and char_length(avatar_url) <= 500),
  constraint professional_profiles_texts check (
    char_length(headline) <= 120 and char_length(bio) <= 2000 and char_length(city) <= 80),
  constraint professional_profiles_specialties check (
    cardinality(specialties) <= 10 and array_position(specialties, null) is null
    and char_length(array_to_string(specialties, ',')) <= 500),
  -- Chi è in vetrina lavora online oppure dichiara una città.
  constraint professional_profiles_place check (
    not is_listed or works_online or char_length(btrim(coalesce(city, ''))) > 0),
  constraint professional_profiles_sponsor check (not is_sponsored or sponsored_until is not null)
);

create index if not exists idx_professional_profiles_listed
  on public.professional_profiles (role_type) where is_listed;

drop trigger if exists trg_updated_at on public.professional_profiles;
create trigger trg_updated_at before update on public.professional_profiles
  for each row execute function public.set_updated_at();

-- La sponsorizzazione la cambiano solo l'admin e il backend (auth.uid() NULL).
create or replace function public.tg_guard_sponsorship()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  _changed boolean;
begin
  if tg_op = 'INSERT' then
    _changed := new.is_sponsored or new.sponsored_until is not null;
  else
    _changed := (new.is_sponsored, new.sponsored_until)
                is distinct from (old.is_sponsored, old.sponsored_until);
  end if;
  if _changed and (select auth.uid()) is not null and not public.is_admin() then
    raise exception 'sponsorship can only be changed by an admin' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_sponsorship on public.professional_profiles;
create trigger trg_guard_sponsorship before insert or update on public.professional_profiles
  for each row execute function public.tg_guard_sponsorship();

-- Chi perde il ruolo esce subito dalla vetrina.
create or replace function public.tg_unlist_on_role_loss()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.professional_profiles set is_listed = false
  where user_id = old.user_id and role_type = old.role and is_listed;
  return null;
end $$;

drop trigger if exists trg_unlist_on_role_loss on public.user_roles;
create trigger trg_unlist_on_role_loss after delete or update of role on public.user_roles
  for each row execute function public.tg_unlist_on_role_loss();

revoke execute on function public.tg_guard_sponsorship(), public.tg_unlist_on_role_loss()
  from public, anon, authenticated;

-- user_id, role_type e created_at non sono aggiornabili dai client.
revoke all on public.professional_profiles from public, anon, authenticated;
grant select on public.professional_profiles to authenticated;
grant insert (user_id, role_type, display_name, avatar_url, headline, bio, specialties, city,
              works_online, is_listed, is_sponsored, sponsored_until)
  on public.professional_profiles to authenticated;
grant update (display_name, avatar_url, headline, bio, specialties, city,
              works_online, is_listed, is_sponsored, sponsored_until)
  on public.professional_profiles to authenticated;
grant all on public.professional_profiles to service_role;
alter table public.professional_profiles enable row level security;

drop policy if exists professional_profiles_select on public.professional_profiles;
create policy professional_profiles_select on public.professional_profiles for select to authenticated
  using (is_listed or user_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists professional_profiles_insert on public.professional_profiles;
create policy professional_profiles_insert on public.professional_profiles for insert to authenticated
  with check (user_id = (select auth.uid()) and public.has_role((select auth.uid()), role_type));

drop policy if exists professional_profiles_update on public.professional_profiles;
create policy professional_profiles_update on public.professional_profiles for update to authenticated
  using (user_id = (select auth.uid()) and public.has_role((select auth.uid()), role_type))
  with check (user_id = (select auth.uid()) and public.has_role((select auth.uid()), role_type));

drop policy if exists professional_profiles_update_admin on public.professional_profiles;
create policy professional_profiles_update_admin on public.professional_profiles for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- 2. Chi ha avviato il collegamento
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.assignment_initiator as enum ('professional', 'athlete');
exception when duplicate_object then null; end $$;

alter table public.athlete_assignments
  add column if not exists initiated_by public.assignment_initiator not null default 'professional';

-- Transizioni consentite ai client (admin e backend, cioè auth.uid() NULL, sono liberi).
--   pending : chi ha RICEVUTO la richiesta -> active|ended; chi l'ha inviata -> ended (annulla)
--   active  : atleta/professionista -> paused|ended
--   paused  : atleta -> active|ended        professionista -> ended
--   ended   : terminale (lo riapre l'admin, o l'atleta con una nuova richiesta)
create or replace function public.tg_validate_assignment()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  _uid         uuid := (select auth.uid());
  _is_athlete  boolean;
  _is_pro      boolean;
  _is_receiver boolean;
  _allowed     boolean;
  _needed      public.app_role;
  _check_role  boolean;
begin
  if tg_op = 'UPDATE' then
    if new.athlete_id <> old.athlete_id
       or new.professional_id <> old.professional_id
       or new.assignment_type <> old.assignment_type then
      raise exception 'athlete_id, professional_id and assignment_type are immutable'
        using errcode = '42501';
    end if;

    -- Un collegamento riaperto lo accetta SEMPRE l'atleta: potrebbe averlo chiuso lui,
    -- e il professionista non deve riavere i suoi dati senza un nuovo consenso.
    new.initiated_by := case
      when old.status = 'ended' and new.status = 'pending' then 'professional'::public.assignment_initiator
      else old.initiated_by
    end;

    if _uid is not null and not public.is_admin() then
      new.started_at := old.started_at;
      if new.status is distinct from old.status then
        _is_athlete  := (_uid = new.athlete_id);
        _is_pro      := (_uid = new.professional_id);
        _is_receiver := case old.initiated_by when 'athlete' then _is_pro else _is_athlete end;
        _allowed := case old.status
          when 'pending' then (_is_receiver and new.status in ('active', 'ended'))
                              or ((_is_athlete or _is_pro) and new.status = 'ended')
          when 'active'  then (_is_athlete or _is_pro) and new.status in ('paused', 'ended')
          when 'paused'  then (_is_athlete and new.status in ('active', 'ended'))
                              or (_is_pro and new.status = 'ended')
          else false
        end;
        if not coalesce(_allowed, false) then
          raise exception 'status transition % -> % not allowed', old.status, new.status
            using errcode = '42501';
        end if;
      end if;
    end if;
  end if;

  -- Ruoli richiesti: all'inserimento e a ogni (ri)attivazione.
  _check_role := (tg_op = 'INSERT');
  if tg_op = 'UPDATE' then
    _check_role := (new.status = 'active' and old.status <> 'active');
  end if;

  if _check_role then
    _needed := case new.assignment_type
                 when 'coaching' then 'coach'::public.app_role
                 else 'nutrizionista'::public.app_role
               end;
    if not exists (select 1 from public.user_roles where user_id = new.professional_id and role = _needed) then
      raise exception 'professional % does not have role %', new.professional_id, _needed;
    end if;
    if not exists (select 1 from public.user_roles where user_id = new.athlete_id and role = 'atleta') then
      raise exception 'athlete % does not have role atleta', new.athlete_id;
    end if;
  end if;

  if new.status = 'ended' then
    new.ended_at := coalesce(new.ended_at, current_date);
  else
    new.ended_at := null;
  end if;
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- 3. Richiesta di collaborazione dell'atleta
-- -----------------------------------------------------------------------------
create or replace function public.request_professional(p_professional_id uuid, p_type public.assignment_type)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  _uid      uuid := (select auth.uid());
  _needed   public.app_role;
  _existing public.athlete_assignments;
  _id       uuid;
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_professional_id is null or p_type is null then
    raise exception 'professional and type are required' using errcode = '22023';
  end if;
  if not public.has_role(_uid, 'atleta') then
    raise exception 'role atleta required' using errcode = '42501';
  end if;
  if p_professional_id = _uid then
    raise exception 'cannot request yourself' using errcode = '22023';
  end if;

  _needed := case p_type when 'coaching' then 'coach'::public.app_role
                         else 'nutrizionista'::public.app_role end;
  if not exists (select 1 from public.professional_profiles
                 where user_id = p_professional_id and role_type = _needed and is_listed) then
    raise exception 'professional not listed' using errcode = '42501';
  end if;

  select * into _existing from public.athlete_assignments
  where athlete_id = _uid and professional_id = p_professional_id and assignment_type = p_type
  for update;

  if found then
    if _existing.status = 'pending' and _existing.initiated_by = 'athlete' then
      return _existing.id; -- doppio clic: la richiesta c'è già
    elsif _existing.status <> 'ended' then
      raise exception 'an open assignment with this professional already exists' using errcode = '23505';
    end if;
    -- Un rapporto chiuso lascia il posto alla nuova richiesta (la terna è unica).
    delete from public.athlete_assignments where id = _existing.id;
  end if;

  insert into public.athlete_assignments (athlete_id, professional_id, assignment_type, status, initiated_by)
  values (_uid, p_professional_id, p_type, 'pending', 'athlete')
  returning id into _id;
  return _id;
end $$;

revoke execute on function public.request_professional(uuid, public.assignment_type) from public, anon;
grant  execute on function public.request_professional(uuid, public.assignment_type) to authenticated;

-- Inviando la richiesta l'atleta mostra il proprio nome al professionista. Tutti gli
-- altri dati restano chiusi fino ad 'active' (my_athlete_ids).
create or replace function public.my_requester_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select aa.athlete_id
  from public.athlete_assignments aa
  where aa.professional_id = (select auth.uid())
    and aa.status = 'pending' and aa.initiated_by = 'athlete'
$$;
revoke execute on function public.my_requester_ids() from public, anon;
grant  execute on function public.my_requester_ids() to authenticated;

drop policy if exists profiles_select_requesters on public.profiles;
create policy profiles_select_requesters on public.profiles for select to authenticated
  using (id in (select public.my_requester_ids()));
