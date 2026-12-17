-- =============================================================================
-- Movera Pro Coach - Messaggi dal modulo contatti.
-- Richiede: 20261217110000. Idempotente.
--
-- Il modulo è aperto a tutti: il client può solo scrivere, tramite una funzione con
-- limiti contro lo spam. Il destinatario lo decide la Edge Function, mai il client.
-- =============================================================================
create table if not exists public.contact_messages (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (char_length(name) between 1 and 100),
  email           text not null check (char_length(email) <= 255),
  subject         text not null check (char_length(subject) between 1 and 150),
  message         text not null check (char_length(message) between 1 and 1000),
  status          text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed')),
  attempts        smallint not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error      text,
  created_at      timestamptz not null default now(),
  sent_at         timestamptz
);
create index if not exists idx_contact_messages_queue
  on public.contact_messages (next_attempt_at) where status in ('pending', 'sending');
create index if not exists idx_contact_messages_created on public.contact_messages (created_at);

revoke all on public.contact_messages from public, anon, authenticated;
grant all on public.contact_messages to service_role;
alter table public.contact_messages enable row level security;

-- Ora il job fa partire anche i messaggi di contatto e cancella quelli vecchi.
create or replace function public.run_email_queue()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _url text;
  _key text;
begin
  delete from public.contact_messages where created_at < now() - interval '12 months';

  if not exists (
    select 1 from public.email_outbox
    where status in ('pending', 'sending') and next_attempt_at <= now()
  ) and not exists (
    select 1 from public.contact_messages
    where status in ('pending', 'sending') and next_attempt_at <= now()
  ) then
    return;
  end if;

  select decrypted_secret into _url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into _key from vault.decrypted_secrets where name = 'anon_key';
  if _url is null or _key is null then
    raise warning 'email queue: project_url o anon_key mancano nel Vault';
    return;
  end if;

  perform net.http_post(
    url := _url || '/functions/v1/send-emails',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || _key),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
end $$;
revoke execute on function public.run_email_queue() from public, anon, authenticated;

-- `_website` è un campo invisibile nel modulo: lo compilano solo i bot.
create or replace function public.submit_contact_message(
  _name text, _email text, _subject text, _message text, _website text default '')
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _mail text := lower(btrim(_email));
begin
  if coalesce(_website, '') <> '' then
    return;
  end if;
  if _mail is null or char_length(_mail) > 255 or _mail !~ '^[^[:space:]@<>,;]+@[^[:space:]@<>,;]+\.[^[:space:]@<>,;]+$' then
    raise exception 'Email non valida.' using errcode = '22023';
  end if;

  -- Uno alla volta: due invii insieme non devono superare i limiti.
  perform pg_advisory_xact_lock(hashtextextended('contact_messages', 0));
  if (select count(*) from public.contact_messages
      where email = _mail and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'Hai già inviato 3 messaggi nelle ultime 24 ore. Ti risponderemo al più presto.';
  end if;
  -- Il totale protegge la quota giornaliera delle email, che serve anche agli inviti.
  if (select count(*) from public.contact_messages where created_at > now() - interval '24 hours') >= 30 then
    raise exception 'Il modulo ha ricevuto troppi messaggi. Scrivici direttamente via email.';
  end if;

  insert into public.contact_messages (name, email, subject, message)
  values (btrim(_name), _mail, btrim(_subject), btrim(_message));

  -- Parte dopo il commit; se non riesce, il messaggio resta in coda per il job.
  begin
    perform public.run_email_queue();
  exception when others then
    raise warning 'contact message: %', sqlerrm;
  end;
end $$;
revoke execute on function public.submit_contact_message(text, text, text, text, text) from public;
grant  execute on function public.submit_contact_message(text, text, text, text, text) to anon, authenticated;

create or replace function public.claim_contact_messages(_limit integer default 10)
returns table (id uuid, name text, email text, subject text, message text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  -- Come per le altre email: oltre le 23 ore Resend non riconosce più i doppioni.
  update public.contact_messages set status = 'failed', last_error = coalesce(last_error, 'expired')
  where status in ('pending', 'sending') and next_attempt_at <= now()
    and (attempts >= 5 or created_at < now() - interval '23 hours');

  return query
  with picked as (
    select c.id from public.contact_messages c
    where c.status in ('pending', 'sending') and c.next_attempt_at <= now()
    order by c.created_at
    limit least(greatest(_limit, 1), 50)
    for update skip locked
  )
  update public.contact_messages c
     set status = 'sending', attempts = c.attempts + 1, next_attempt_at = now() + interval '10 minutes'
    from picked where c.id = picked.id
  returning c.id, c.name, c.email, c.subject, c.message;
end $$;

create or replace function public.finish_contact_message(_id uuid, _error text default null, _retry boolean default false)
returns void language sql security definer set search_path = ''
as $$
  update public.contact_messages
     set status = case when _error is null then 'sent' when _retry then 'pending' else 'failed' end,
         sent_at = case when _error is null then now() end,
         last_error = left(_error, 500),
         next_attempt_at = now() + interval '1 minute' * power(4, attempts)
   where id = _id and status = 'sending'
$$;
revoke execute on function public.claim_contact_messages(integer), public.finish_contact_message(uuid, text, boolean)
  from public, anon, authenticated;
grant execute on function public.claim_contact_messages(integer), public.finish_contact_message(uuid, text, boolean) to service_role;
