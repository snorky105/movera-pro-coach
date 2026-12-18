-- =============================================================================
-- Movera Pro Coach - L'amministratore elimina un account.
-- Richiede: 20261218140000. Idempotente, aggiunge solo funzioni.
--
-- Le chiama la Edge Function `delete-account` con la sessione dell'amministratore: tra la prima
-- e la seconda chiude l'abbonamento e toglie i file, che da qui non si possono toccare.
-- =============================================================================

-- Chi può eliminare chi. Non esposta ai client.
create or replace function public.assert_can_delete_account(_user_id uuid)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Solo un amministratore può eliminare un account.' using errcode = '42501';
  end if;
  if _user_id = (select auth.uid()) then
    raise exception 'Il tuo account si elimina da "Il mio account".' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users where id = _user_id) then
    raise exception 'Account non trovato: forse è già stato eliminato.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.user_roles where user_id = _user_id and role = 'admin') then
    raise exception 'È un amministratore: togli prima il ruolo Admin.' using errcode = '42501';
  end if;
end $$;
revoke execute on function public.assert_can_delete_account(uuid) from public, anon, authenticated;

-- Quello che serve per riconoscere la persona prima di eliminarla. Nessun dato sanitario.
create or replace function public.admin_account_summary(_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.assert_can_delete_account(_user_id);
  return jsonb_build_object(
    'email', (select email from auth.users where id = _user_id),
    'athletes', (select count(distinct athlete_id) from public.athlete_assignments
                 where professional_id = _user_id and status in ('active', 'paused')),
    'professionals', (select count(distinct professional_id) from public.athlete_assignments
                      where athlete_id = _user_id and status in ('active', 'paused')),
    'subscription', exists (select 1 from public.billing_accounts where user_id = _user_id
                            and stripe_subscription_id is not null
                            and coalesce(status, '') not in ('canceled', 'incomplete_expired'))
  );
end $$;
revoke execute on function public.admin_account_summary(uuid) from public, anon;
grant execute on function public.admin_account_summary(uuid) to authenticated;

create or replace function public.admin_delete_account(_user_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _sub    text := current_setting('request.jwt.claim.sub', true);
  _claims text := current_setting('request.jwt.claims', true);
  _files  boolean := false;
begin
  -- Lo stesso blocco di delete_my_account: due eliminazioni insieme si mettono in fila.
  perform pg_advisory_xact_lock(hashtextextended('delete_my_account', 0));
  if (public.admin_account_summary(_user_id) ->> 'subscription')::boolean then
    raise exception 'L''abbonamento è ancora attivo: riprova.';
  end if;
  if to_regclass('storage.objects') is not null then
    execute $q$select exists (select 1 from storage.objects
      where bucket_id in ('progress-photos', 'avatars', 'exercise-videos') and name like $1 || '/%')$q$ into _files using _user_id::text;
    if _files then
      raise exception 'Alcuni file non sono stati eliminati. Riprova.';
    end if;
  end if;

  -- Nel registro resta solo il codice: il nome di chi è stato eliminato non va conservato.
  perform public.log_activity('account.deleted', null, _user_id, 'codice ' || left(_user_id::text, 8), false, true);

  -- A cascata si eliminano schede, inviti e ruoli: senza identità i trigger non li registrano
  -- uno per uno, con i loro titoli, come operazioni dell'amministratore.
  perform set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);
  delete from auth.users where id = _user_id;
  perform set_config('request.jwt.claim.sub', coalesce(_sub, ''), true),
          set_config('request.jwt.claims', coalesce(_claims, ''), true);
end $$;
revoke execute on function public.admin_delete_account(uuid) from public, anon;
grant execute on function public.admin_delete_account(uuid) to authenticated;
