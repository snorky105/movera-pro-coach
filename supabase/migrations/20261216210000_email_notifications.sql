-- =============================================================================
-- Movera Pro Coach - Coda delle email (inviti, richieste, risposte).
-- Richiede: 20261216150000, 20261216180000. Idempotente.
--
-- I trigger accodano l'email nella stessa transazione dell'evento. La Edge Function
-- `send-emails` legge la coda con la chiave di servizio e spedisce con Resend.
-- Destinatario e contenuto li decide solo il database, mai il client.
-- =============================================================================
create table if not exists public.email_outbox (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('invitation', 'invite', 'request', 'accepted', 'declined')),
  actor_id        uuid not null references public.profiles(id) on delete cascade,
  recipient_id    uuid references public.profiles(id) on delete cascade,
  recipient_email text, -- solo per chi non è ancora registrato
  assignment_type public.assignment_type not null,
  assignment_id   uuid references public.athlete_assignments(id) on delete set null,
  invitation_id   uuid references public.assignment_invitations(id) on delete set null,
  status          text not null default 'pending'
                  check (status in ('pending', 'sending', 'sent', 'skipped', 'failed')),
  attempts        smallint not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error      text,
  created_at      timestamptz not null default now(),
  sent_at         timestamptz,
  constraint email_outbox_one_recipient check ((recipient_id is null) <> (recipient_email is null))
);

create index if not exists idx_email_outbox_queue
  on public.email_outbox (next_attempt_at) where status in ('pending', 'sending');
create index if not exists idx_email_outbox_actor on public.email_outbox (actor_id, created_at);
create index if not exists idx_email_outbox_recipient on public.email_outbox (recipient_id);
create index if not exists idx_email_outbox_assignment on public.email_outbox (assignment_id);
create index if not exists idx_email_outbox_invitation on public.email_outbox (invitation_id);

-- Nessun client legge o scrive la coda: contiene indirizzi email.
revoke all on public.email_outbox from public, anon, authenticated;
grant all on public.email_outbox to service_role;
alter table public.email_outbox enable row level security;

-- -----------------------------------------------------------------------------
-- 1. Accodamento
-- -----------------------------------------------------------------------------
-- Contro lo spam: la stessa email non riparte entro 24 ore e ogni utente avvia al
-- massimo 30 inviti o richieste al giorno. Le righe restano anche se l'invito viene
-- annullato, quindi annullare e rifare non azzera i conteggi.
create or replace function public.queue_email(
  _kind text, _actor uuid, _recipient_id uuid, _recipient_email text,
  _type public.assignment_type, _assignment_id uuid, _invitation_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _first_contact text[] := array['invitation', 'invite', 'request'];
begin
  perform pg_advisory_xact_lock(hashtextextended('email_outbox:' || _actor::text, 0));

  if exists (
    select 1 from public.email_outbox o
    where o.actor_id = _actor and o.kind = _kind and o.assignment_type = _type
      and o.recipient_id is not distinct from _recipient_id
      and o.recipient_email is not distinct from _recipient_email
      and o.created_at > now() - interval '24 hours'
      and o.status <> 'skipped'
  ) then
    return;
  end if;

  if _kind = any (_first_contact) and (
    select count(*) from public.email_outbox o
    where o.actor_id = _actor and o.kind = any (_first_contact) and o.created_at > now() - interval '24 hours'
  ) >= 30 then
    raise exception 'Hai raggiunto il limite di 30 inviti o richieste in 24 ore. Riprova più tardi.';
  end if;

  insert into public.email_outbox
    (kind, actor_id, recipient_id, recipient_email, assignment_type, assignment_id, invitation_id)
  values (_kind, _actor, _recipient_id, _recipient_email, _type, _assignment_id, _invitation_id);
end $$;

-- Invito a chi non è registrato (o rinnovo di un invito esistente).
create or replace function public.tg_queue_invitation_email()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) = new.professional_id then
    perform public.queue_email('invitation', new.professional_id, null, new.email,
                               new.assignment_type, null, new.id);
  end if;
  return null;
end $$;

drop trigger if exists trg_queue_email on public.assignment_invitations;
create trigger trg_queue_email after insert or update of expires_at on public.assignment_invitations
  for each row execute function public.tg_queue_invitation_email();

create or replace function public.tg_queue_assignment_email()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  _uid    uuid := (select auth.uid());
  _is_pro boolean := (_uid = new.professional_id);
  _is_ath boolean := (_uid = new.athlete_id);
begin
  if tg_op = 'INSERT' then
    -- Gli inviti convertiti alla registrazione non hanno l'autore come utente
    -- corrente: l'email è già partita e non si ripete.
    if new.status = 'pending' and _is_pro and new.initiated_by = 'professional' then
      perform public.queue_email('invite', _uid, new.athlete_id, null, new.assignment_type, new.id, null);
    elsif new.status = 'pending' and _is_ath and new.initiated_by = 'athlete' then
      perform public.queue_email('request', _uid, new.professional_id, null, new.assignment_type, new.id, null);
    end if;
  elsif old.status = 'pending' and new.status = 'active' then
    if _is_ath then
      perform public.queue_email('accepted', _uid, new.professional_id, null, new.assignment_type, new.id, null);
    elsif _is_pro then
      perform public.queue_email('accepted', _uid, new.athlete_id, null, new.assignment_type, new.id, null);
    end if;
  elsif old.status = 'pending' and new.status = 'ended' and _is_pro and new.initiated_by = 'athlete' then
    perform public.queue_email('declined', _uid, new.athlete_id, null, new.assignment_type, new.id, null);
  elsif old.status = 'ended' and new.status = 'pending' then
    -- Riaperto dall'admin: deve accettare l'atleta.
    perform public.queue_email('invite', new.professional_id, new.athlete_id, null, new.assignment_type, new.id, null);
  end if;
  return null;
end $$;

drop trigger if exists trg_queue_email on public.athlete_assignments;
create trigger trg_queue_email after insert or update of status on public.athlete_assignments
  for each row execute function public.tg_queue_assignment_email();

-- -----------------------------------------------------------------------------
-- 2. Lettura della coda (solo Edge Function)
-- -----------------------------------------------------------------------------
-- Resend ricorda la Idempotency-Key per 24 ore: oltre le 23 non si ritenta più,
-- altrimenti la stessa email potrebbe arrivare due volte.
create or replace function public.claim_emails(_limit integer default 10)
returns table (id uuid, kind text, recipient text, actor_name text,
               assignment_type public.assignment_type, to_professional boolean)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  delete from public.email_outbox where created_at < now() - interval '30 days';

  update public.email_outbox set status = 'failed', last_error = coalesce(last_error, 'expired')
  where status in ('pending', 'sending') and next_attempt_at <= now()
    and (attempts >= 5 or created_at < now() - interval '23 hours');

  -- Eventi superati nel frattempo (invito annullato, già accettato, ...).
  update public.email_outbox o set status = 'skipped'
  where o.status = 'pending' and not (case o.kind
    when 'invitation' then exists (
      select 1 from public.assignment_invitations i where i.id = o.invitation_id and i.expires_at > now())
    else exists (
      select 1 from public.athlete_assignments a where a.id = o.assignment_id and a.status = (case o.kind
        when 'accepted' then 'active' when 'declined' then 'ended' else 'pending' end)::public.assignment_status)
  end);

  return query
  with picked as (
    select o.id from public.email_outbox o
    where o.status in ('pending', 'sending') and o.next_attempt_at <= now()
    order by o.created_at
    limit least(greatest(_limit, 1), 50)
    for update skip locked
  ), claimed as (
    update public.email_outbox o
       set status = 'sending', attempts = o.attempts + 1, next_attempt_at = now() + interval '10 minutes'
      from picked where o.id = picked.id
    returning o.*
  )
  select c.id, c.kind, coalesce(c.recipient_email, u.email::text),
         coalesce(nullif(btrim(pp.display_name), ''), nullif(btrim(p.full_name), '')),
         c.assignment_type, coalesce(a.professional_id = c.recipient_id, false)
  from claimed c
  join public.profiles p on p.id = c.actor_id
  left join auth.users u on u.id = c.recipient_id
  left join public.athlete_assignments a on a.id = c.assignment_id
  -- Il nome di vetrina solo quando a scrivere è il professionista.
  left join public.professional_profiles pp
    on pp.user_id = c.actor_id
   and (c.kind = 'invitation' or a.professional_id = c.actor_id)
   and pp.role_type = case c.assignment_type when 'coaching' then 'coach'::public.app_role
                                             else 'nutrizionista'::public.app_role end;
end $$;

create or replace function public.finish_email(_id uuid, _error text default null, _retry boolean default false)
returns void language sql security definer set search_path = ''
as $$
  update public.email_outbox
     set status = case when _error is null then 'sent' when _retry then 'pending' else 'failed' end,
         sent_at = case when _error is null then now() end,
         last_error = left(_error, 500),
         next_attempt_at = now() + interval '1 minute' * power(4, attempts)
   where id = _id and status = 'sending'
$$;

revoke execute on function
  public.queue_email(text, uuid, uuid, text, public.assignment_type, uuid, uuid),
  public.tg_queue_invitation_email(), public.tg_queue_assignment_email(),
  public.claim_emails(integer), public.finish_email(uuid, text, boolean)
  from public, anon, authenticated;
grant execute on function public.claim_emails(integer), public.finish_email(uuid, text, boolean) to service_role;
