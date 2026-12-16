-- =============================================================================
-- Movera Pro Coach - Log degli accessi e degli errori dell'app.
-- Richiede: 20261216230000. Idempotente.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Accessi riusciti e cambi di password, nel registro attività (access.*)
-- -----------------------------------------------------------------------------
-- I tentativi falliti non passano dal database: si trovano nei log Auth di Supabase.
create or replace function public.tg_log_access()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.last_sign_in_at is distinct from old.last_sign_in_at and new.last_sign_in_at is not null then
    insert into public.activity_log (actor_id, action) select p.id, 'access.login' from public.profiles p where p.id = new.id;
  end if;
  if new.encrypted_password is distinct from old.encrypted_password then
    insert into public.activity_log (actor_id, action) select p.id, 'access.password' from public.profiles p where p.id = new.id;
  end if;
  delete from public.activity_log where created_at < now() - interval '12 months';
  return null;
exception when others then
  -- Il registro non deve mai impedire a qualcuno di entrare.
  raise warning 'access log: %', sqlerrm;
  return null;
end $$;
revoke execute on function public.tg_log_access() from public, anon, authenticated;

drop trigger if exists trg_log_access on auth.users;
create trigger trg_log_access after update of last_sign_in_at, encrypted_password on auth.users
  for each row execute function public.tg_log_access();

-- -----------------------------------------------------------------------------
-- 2. Errori dell'app, raggruppati: una riga per errore con il numero di volte
-- -----------------------------------------------------------------------------
create table if not exists public.app_errors (
  fingerprint  text primary key,
  source       text not null check (source in ('render', 'script', 'query', 'mutation', 'email')),
  message      text not null,
  stack        text,
  path         text,
  user_agent   text,
  is_anonymous boolean not null, -- visto per la prima volta senza accesso
  last_user_id uuid references public.profiles(id) on delete set null,
  occurrences  integer not null default 1,
  first_seen   timestamptz not null default now(),
  last_seen    timestamptz not null default now()
);
create index if not exists idx_app_errors_last_seen on public.app_errors (last_seen desc);
create index if not exists idx_app_errors_first_seen on public.app_errors (first_seen);
create index if not exists idx_app_errors_last_user on public.app_errors (last_user_id);

-- L'admin legge, ed elimina gli errori risolti. Si scrive solo con report_error().
revoke all on public.app_errors from public, anon, authenticated;
grant select, delete on public.app_errors to authenticated;
grant all on public.app_errors to service_role;
alter table public.app_errors enable row level security;
drop policy if exists app_errors_select on public.app_errors;
create policy app_errors_select on public.app_errors for select to authenticated using ((select public.is_admin()));
drop policy if exists app_errors_delete on public.app_errors;
create policy app_errors_delete on public.app_errors for delete to authenticated using ((select public.is_admin()));

-- Aperta anche a chi non ha effettuato l'accesso (la pagina di login può rompersi), perciò
-- con limiti agli errori NUOVI. Sono separati: chi non è registrato non può esaurire
-- lo spazio degli errori segnalati dagli utenti.
create or replace function public.report_error(
  p_source text, p_message text, p_stack text default null, p_path text default null, p_user_agent text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _uid  uuid := (select p.id from public.profiles p where p.id = (select auth.uid()));
  _anon boolean := _uid is null;
  _hourly integer := case when _anon then 20 else 100 end;
  _msg  text := left(btrim(p_message), 500);
  _path text := left(p_path, 200);
  _key  text;
begin
  if coalesce(_msg, '') = '' or p_source is null then
    return;
  end if;
  _key := md5(concat_ws('|', p_source, _msg, _path));

  update public.app_errors
     set occurrences = occurrences + 1, last_seen = now(),
         last_user_id = coalesce(_uid, last_user_id), user_agent = left(p_user_agent, 300)
   where fingerprint = _key;
  if found then
    return;
  end if;

  delete from public.app_errors where last_seen < now() - interval '90 days';
  if (select count(*) from public.app_errors
      where is_anonymous = _anon and first_seen > now() - interval '1 hour') >= _hourly
     or (select count(*) from public.app_errors where is_anonymous = _anon) >= 1000 then
    return;
  end if;

  insert into public.app_errors (fingerprint, source, message, stack, path, user_agent, is_anonymous, last_user_id)
  values (_key, p_source, _msg, left(p_stack, 4000), _path, left(p_user_agent, 300), _anon, _uid)
  on conflict (fingerprint) do update set occurrences = public.app_errors.occurrences + 1, last_seen = now();
end $$;
revoke execute on function public.report_error(text, text, text, text, text) from public;
grant  execute on function public.report_error(text, text, text, text, text) to anon, authenticated;
