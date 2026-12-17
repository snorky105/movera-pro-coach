-- =============================================================================
-- Movera Pro Coach - Ogni 10 minuti fa ripartire le email rimaste in coda.
-- Richiede: 20261216210000. Idempotente.
--
-- Indirizzo e chiave cambiano per ambiente, quindi stanno nel Vault e non qui:
--   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
--   select vault.create_secret('<chiave anon, JWT>', 'anon_key');
-- Finché mancano non parte nulla. La chiave anon è pubblica: serve solo a superare
-- il controllo JWT della funzione, che spedisce soltanto ciò che è già in coda.
-- =============================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.run_email_queue()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _url text;
  _key text;
begin
  if not exists (
    select 1 from public.email_outbox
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

-- Con lo stesso nome il job viene aggiornato, non duplicato.
select cron.schedule('send-emails', '*/10 * * * *', 'select public.run_email_queue()');
