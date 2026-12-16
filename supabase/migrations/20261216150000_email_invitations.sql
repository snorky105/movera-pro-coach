-- =============================================================================
-- Movera Pro Coach - Inviti via email ad atleti non ancora registrati.
-- Richiede: 20261216140000 (workflow 'pending' e invite_athlete).
-- Idempotente.
--
--   invite_athlete(email, tipo)
--     email di un atleta registrato -> athlete_assignments 'pending' (come prima)
--     altrimenti                    -> riga in assignment_invitations
--   Quando un utente con quella email ottiene il ruolo 'atleta' (registrazione o
--   ruolo assegnato dall'admin) gli inviti non scaduti diventano assegnamenti
--   'pending' e la riga viene eliminata. L'atleta deve comunque ACCETTARE: un
--   invito da solo non dà mai accesso ai dati.
--
-- NB: questa migrazione registra l'invito, NON spedisce l'email (serve una Edge
-- Function o un provider esterno).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. TABELLA
-- -----------------------------------------------------------------------------
create table if not exists public.assignment_invitations (
  id              uuid primary key default gen_random_uuid(),
  email           text not null,
  professional_id uuid not null references public.profiles(id) on delete cascade,
  assignment_type public.assignment_type not null,
  expires_at      timestamptz not null default now() + interval '30 days',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid references auth.users(id) on delete set null,
  constraint assignment_invitations_unique unique (email, professional_id, assignment_type),
  constraint assignment_invitations_email_normalized check (email = lower(btrim(email)))
);

create index if not exists idx_assignment_invitations_professional
  on public.assignment_invitations (professional_id);
create index if not exists idx_assignment_invitations_created_by
  on public.assignment_invitations (created_by);

drop trigger if exists trg_audit on public.assignment_invitations;
create trigger trg_audit before insert or update on public.assignment_invitations
  for each row execute function public.tg_audit();

-- -----------------------------------------------------------------------------
-- 2. PRIVILEGI E RLS
-- -----------------------------------------------------------------------------
-- Il client legge e annulla (DELETE) i propri inviti; li crea solo invite_athlete().
revoke all on public.assignment_invitations from anon, public, authenticated;
grant select, delete on public.assignment_invitations to authenticated;
grant all on public.assignment_invitations to service_role;

alter table public.assignment_invitations enable row level security;

drop policy if exists invitations_select on public.assignment_invitations;
create policy invitations_select on public.assignment_invitations for select to authenticated
  using (professional_id = (select auth.uid()) or public.is_admin());

drop policy if exists invitations_delete on public.assignment_invitations;
create policy invitations_delete on public.assignment_invitations for delete to authenticated
  using (professional_id = (select auth.uid()) or public.is_admin());

-- -----------------------------------------------------------------------------
-- 3. invite_athlete: ora gestisce anche le email non registrate
-- -----------------------------------------------------------------------------
-- La funzione risponde sempre allo stesso modo (void). Il professionista vede però
-- se l'invito è diventato un assegnamento o è rimasto un invito via email, quindi
-- può dedurre se quell'indirizzo appartiene a un atleta registrato.
create or replace function public.invite_athlete(_email text, _type public.assignment_type)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _uid     uuid := (select auth.uid());
  _mail    text := lower(btrim(_email));
  _needed  public.app_role;
  _athlete uuid;
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  if _type is null then
    raise exception 'assignment type is required' using errcode = '22023';
  end if;

  _needed := case _type when 'coaching' then 'coach'::public.app_role
                        else 'nutrizionista'::public.app_role end;
  if not exists (select 1 from public.user_roles where user_id = _uid and role = _needed) then
    raise exception 'role % required to invite for %', _needed, _type using errcode = '42501';
  end if;

  if _mail is null or length(_mail) > 320 or _mail !~ '^[^[:space:]@]+@[^[:space:]@]+$' then
    raise exception 'invalid email' using errcode = '22023';
  end if;

  -- Invitare se stessi non ha senso: nessun errore, nessuna riga.
  if exists (select 1 from auth.users where id = _uid and lower(email) = _mail) then
    return;
  end if;

  select u.id into _athlete
  from auth.users u
  join public.user_roles ur on ur.user_id = u.id and ur.role = 'atleta'
  where u.email = _mail
  limit 1;

  if _athlete is not null then
    -- Un rapporto rifiutato/chiuso ('ended') NON viene riaperto: lo fa solo l'admin.
    insert into public.athlete_assignments (athlete_id, professional_id, assignment_type, status)
    values (_athlete, _uid, _type, 'pending')
    on conflict (athlete_id, professional_id, assignment_type) do nothing;
  else
    -- Re-invitare la stessa email rinnova la scadenza.
    insert into public.assignment_invitations (email, professional_id, assignment_type)
    values (_mail, _uid, _type)
    on conflict (email, professional_id, assignment_type)
      do update set expires_at = excluded.expires_at;
  end if;
end $$;

revoke execute on function public.invite_athlete(text, public.assignment_type) from public, anon;
grant  execute on function public.invite_athlete(text, public.assignment_type) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Conversione degli inviti quando l'utente diventa atleta
-- -----------------------------------------------------------------------------
-- Su user_roles e non su auth.users: copre sia la registrazione (handle_new_user
-- inserisce il ruolo) sia il ruolo 'atleta' aggiunto dopo dall'admin.
create or replace function public.tg_claim_invitations()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  _mail text;
begin
  select lower(u.email) into _mail from auth.users u where u.id = new.user_id;
  if _mail is null then
    return null;
  end if;

  -- Il join sul ruolo è essenziale: tg_validate_assignment solleva un errore se il
  -- professionista non ha più il ruolo, e qui bloccherebbe la registrazione.
  insert into public.athlete_assignments (athlete_id, professional_id, assignment_type, status)
  select new.user_id, i.professional_id, i.assignment_type, 'pending'
  from public.assignment_invitations i
  join public.user_roles ur
    on ur.user_id = i.professional_id
   and ur.role = case i.assignment_type
                   when 'coaching' then 'coach'::public.app_role
                   else 'nutrizionista'::public.app_role
                 end
  where i.email = _mail
    and i.expires_at > now()
    and i.professional_id <> new.user_id
  on conflict (athlete_id, professional_id, assignment_type) do nothing;

  delete from public.assignment_invitations where email = _mail;
  return null;
end $$;

revoke execute on function public.tg_claim_invitations() from public, anon, authenticated;

drop trigger if exists trg_claim_invitations on public.user_roles;
create trigger trg_claim_invitations
  after insert or update of role on public.user_roles
  for each row when (new.role = 'atleta')
  execute function public.tg_claim_invitations();
