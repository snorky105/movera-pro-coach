-- =============================================================================
-- Movera Pro Coach - Registro delle attività: chi ha fatto cosa, e quando.
-- Richiede: tutte le migrazioni fino a 20261216220000. Idempotente.
--
-- Lo scrivono solo i trigger, nella stessa transazione dell'operazione. Nessun client
-- può scriverlo, modificarlo o leggerlo direttamente: si legge con get_activity().
-- Non contiene dati sanitari, misure, note né indirizzi email. Dopo 12 mesi le righe
-- vengono eliminate. Le operazioni del backend (auth.uid() NULL) non si registrano.
-- =============================================================================
create table if not exists public.activity_log (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor_id   uuid references public.profiles(id) on delete set null,
  subject_id uuid references public.profiles(id) on delete set null, -- l'altra persona coinvolta
  action     text not null check (action ~ '^[a-z]+\.[a-z]+$'),       -- categoria.evento
  entity_id  uuid,
  detail     text,
  is_private boolean not null default false, -- bozze: il subject non deve saperne nulla
  by_admin   boolean not null default false
);

create index if not exists idx_activity_log_created on public.activity_log (created_at);
create index if not exists idx_activity_log_actor on public.activity_log (actor_id, id desc);
create index if not exists idx_activity_log_subject on public.activity_log (subject_id, id desc);

revoke all on public.activity_log from public, anon, authenticated;
grant all on public.activity_log to service_role;
alter table public.activity_log enable row level security;

-- -----------------------------------------------------------------------------
-- 1. Scrittura
-- -----------------------------------------------------------------------------
create or replace function public.log_activity(
  _action text, _subject uuid, _entity uuid, _detail text default null,
  _private boolean default false, _by_admin boolean default false)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  -- Riletti da profiles: durante la cancellazione di un account la riga non c'è più.
  _actor uuid := (select p.id from public.profiles p where p.id = (select auth.uid()));
begin
  if _actor is null then
    return;
  end if;
  -- Salvataggi ravvicinati dello stesso elemento: basta una riga.
  if _action like '%.updated' and exists (
    select 1 from public.activity_log l
    where l.actor_id = _actor and l.action = _action and l.entity_id = _entity
      and l.is_private = _private and l.created_at > now() - interval '1 hour'
  ) then
    return;
  end if;
  delete from public.activity_log where created_at < now() - interval '12 months';
  insert into public.activity_log (actor_id, subject_id, action, entity_id, detail, is_private, by_admin)
  values (_actor, (select p.id from public.profiles p where p.id = _subject and p.id <> _actor),
          _action, _entity, left(_detail, 200), _private, _by_admin);
end $$;

create or replace function public.tg_log_plan()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  _kind  text := case tg_table_name when 'workout_plans' then 'workout' else 'nutrition' end;
  _row   record;
  _event text;
begin
  if tg_op = 'DELETE' then
    _row := old;
    _event := 'deleted';
  else
    _row := new;
    _event := case
      when tg_op = 'INSERT' and new.status = 'draft' then 'created'
      when tg_op = 'INSERT' or new.status is distinct from old.status then
        case new.status when 'active' then 'activated' when 'archived' then 'archived' else 'updated' end
      else 'updated' end;
  end if;
  perform public.log_activity(_kind || '.' || _event, _row.athlete_id, _row.id, _row.title, _row.status = 'draft');
  return null;
end $$;

drop trigger if exists trg_log on public.workout_plans;
create trigger trg_log after insert or update or delete on public.workout_plans
  for each row execute function public.tg_log_plan();
drop trigger if exists trg_log on public.nutrition_plans;
create trigger trg_log after insert or update or delete on public.nutrition_plans
  for each row execute function public.tg_log_plan();

create or replace function public.tg_log_assignment()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  _uid    uuid := (select auth.uid());
  _is_ath boolean := coalesce(_uid = new.athlete_id, false);
  _is_pro boolean := coalesce(_uid = new.professional_id, false);
  _event  text;
begin
  if tg_op = 'INSERT' then
    -- Gli inviti convertiti alla registrazione sono già nel registro.
    _event := case when _is_pro then 'invited' when _is_ath then 'requested' end;
  elsif new.status is distinct from old.status then
    _event := case
      when new.status = 'pending' then 'reopened'
      when new.status = 'paused' then 'paused'
      when new.status = 'active' then case old.status when 'pending' then 'accepted' else 'resumed' end
      when old.status <> 'pending' then 'ended'
      when (old.initiated_by = 'athlete' and _is_ath) or (old.initiated_by = 'professional' and _is_pro) then 'cancelled'
      else 'declined' end;
  end if;
  if _event is not null then
    perform public.log_activity('assignment.' || _event,
      case when _is_ath then new.professional_id else new.athlete_id end,
      new.id, new.assignment_type::text, false, not _is_ath and not _is_pro);
  end if;
  return null;
end $$;

drop trigger if exists trg_log on public.athlete_assignments;
create trigger trg_log after insert or update of status on public.athlete_assignments
  for each row execute function public.tg_log_assignment();

-- Inviti a chi non è registrato: senza l'indirizzo, che è di un estraneo alla piattaforma.
create or replace function public.tg_log_invitation()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  _row record;
begin
  if tg_op = 'DELETE' then _row := old; else _row := new; end if;
  if (select auth.uid()) = _row.professional_id then
    perform public.log_activity(case tg_op when 'DELETE' then 'invitation.cancelled' else 'invitation.sent' end,
                                null, _row.id, _row.assignment_type::text);
  end if;
  return null;
end $$;

drop trigger if exists trg_log on public.assignment_invitations;
create trigger trg_log after insert or delete on public.assignment_invitations
  for each row execute function public.tg_log_invitation();

create or replace function public.tg_log_role()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.log_activity('role.removed', old.user_id, old.id, old.role::text, false, public.is_admin());
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.log_activity('role.added', new.user_id, new.id, new.role::text, false, public.is_admin());
  end if;
  return null;
end $$;

drop trigger if exists trg_log on public.user_roles;
create trigger trg_log after insert or delete or update of role on public.user_roles
  for each row execute function public.tg_log_role();

create or replace function public.tg_log_profile()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  _other boolean := (select auth.uid()) is distinct from new.user_id;
  _known boolean := false;
begin
  if tg_op = 'UPDATE' then
    if (new.is_sponsored, new.sponsored_until) is distinct from (old.is_sponsored, old.sponsored_until) then
      perform public.log_activity(case when new.is_sponsored then 'sponsorship.granted' else 'sponsorship.revoked' end,
                                  new.user_id, new.id, new.role_type::text, false, true);
      _known := true;
    end if;
    if new.is_listed is distinct from old.is_listed then
      perform public.log_activity(case when new.is_listed then 'profile.listed' else 'profile.unlisted' end,
                                  new.user_id, new.id, new.role_type::text, false, _other);
      _known := true;
    end if;
  elsif new.is_listed then
    perform public.log_activity('profile.listed', new.user_id, new.id, new.role_type::text, false, _other);
    _known := true;
  end if;
  if not _known then
    perform public.log_activity('profile.updated', new.user_id, new.id, new.role_type::text, false, _other);
  end if;
  return null;
end $$;

drop trigger if exists trg_log on public.professional_profiles;
create trigger trg_log after insert or update on public.professional_profiles
  for each row execute function public.tg_log_profile();

-- -----------------------------------------------------------------------------
-- 2. Lettura
-- -----------------------------------------------------------------------------
-- Ognuno vede ciò che ha fatto e ciò che altri hanno fatto nei suoi confronti, bozze
-- escluse. L'admin, con p_all, vede tutto tranne i titoli dei piani altrui.
-- Il professionista non scopre il nome di chi ha invitato finché questi non accetta:
-- al suo posto trova l'indirizzo che ha scritto lui.
create or replace function public.get_activity(
  p_all boolean default false, p_category text default null,
  p_before bigint default null, p_limit integer default 50)
returns table (id bigint, created_at timestamptz, action text, actor_name text, is_mine boolean,
               subject_name text, about_me boolean, detail text)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  _uid uuid := (select auth.uid());
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_all and not public.is_admin() then
    raise exception 'admin required' using errcode = '42501';
  end if;
  return query
  select l.id, l.created_at, l.action,
         case when l.by_admin and not coalesce(p_all, false) and l.actor_id is distinct from _uid
              then 'Amministrazione'
              when h.hidden and l.actor_id is distinct from _uid then h.invited_email else a.full_name end,
         coalesce(l.actor_id = _uid, false),
         case when h.hidden and l.subject_id is distinct from _uid then h.invited_email else s.full_name end,
         coalesce(l.subject_id = _uid, false),
         case when split_part(l.action, '.', 1) not in ('workout', 'nutrition') or l.actor_id = _uid
                   or (l.subject_id = _uid and not l.is_private) then l.detail end
  from public.activity_log l
  left join public.profiles a on a.id = l.actor_id
  left join public.profiles s on s.id = l.subject_id
  left join lateral (
    select true as hidden, aa.invited_email
    from public.athlete_assignments aa
    where not coalesce(p_all, false) and split_part(l.action, '.', 1) = 'assignment'
      and aa.id = l.entity_id and aa.professional_id = _uid
      and aa.initiated_by = 'professional' and aa.status in ('pending', 'ended')
      and not exists (select 1 from public.activity_log x
                      where x.entity_id = aa.id and x.action in ('assignment.accepted', 'assignment.requested'))
  ) h on true
  where (p_all or l.actor_id = _uid or (l.subject_id = _uid and not l.is_private))
    and (p_category is null or split_part(l.action, '.', 1) = any (string_to_array(p_category, ',')))
    and (p_before is null or l.id < p_before)
  order by l.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
end $$;

revoke execute on function
  public.log_activity(text, uuid, uuid, text, boolean, boolean), public.tg_log_plan(), public.tg_log_assignment(),
  public.tg_log_invitation(), public.tg_log_role(), public.tg_log_profile()
  from public, anon, authenticated;
revoke execute on function public.get_activity(boolean, text, bigint, integer) from public, anon;
grant  execute on function public.get_activity(boolean, text, bigint, integer) to authenticated;
