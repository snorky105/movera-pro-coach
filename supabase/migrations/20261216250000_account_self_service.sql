-- =============================================================================
-- Movera Pro Coach - Gestione autonoma dell'account: foto profilo, copia dei propri
-- dati, cancellazione.
-- Richiede: tutte le migrazioni fino a 20261216240000. Idempotente.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Foto profilo: bucket pubblico in lettura, ognuno scrive solo nella sua cartella
-- -----------------------------------------------------------------------------
do $$
declare
  _own text := $p$bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text$p$;
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'schema storage assente: sezione Storage saltata';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
                                 allowed_mime_types = excluded.allowed_mime_types;

  drop policy if exists avatars_select on storage.objects;
  execute format('create policy avatars_select on storage.objects for select to authenticated using (%s)', _own);
  drop policy if exists avatars_insert on storage.objects;
  execute format('create policy avatars_insert on storage.objects for insert to authenticated with check (%s)', _own);
  drop policy if exists avatars_update on storage.objects;
  execute format('create policy avatars_update on storage.objects for update to authenticated using (%s) with check (%s)', _own, _own);
  drop policy if exists avatars_delete on storage.objects;
  execute format('create policy avatars_delete on storage.objects for delete to authenticated using (%s)', _own);
end $$;

-- -----------------------------------------------------------------------------
-- 2. Copia dei propri dati
-- -----------------------------------------------------------------------------
-- SECURITY INVOKER: valgono le policy, quindi restano fuori le bozze del professionista
-- e i dati degli altri.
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
      ('profiles', 'id'), ('user_roles', 'user_id'), ('professional_profiles', 'user_id'),
      ('athlete_assignments', 'athlete_id'), ('athlete_assignments', 'professional_id'),
      ('assignment_invitations', 'professional_id'),
      ('check_ins', 'athlete_id'), ('body_measurements', 'athlete_id'), ('journal_entries', 'athlete_id'),
      ('food_diary_entries', 'athlete_id'), ('workout_plans', 'athlete_id'), ('workout_blocks', 'athlete_id'),
      ('workout_exercises', 'athlete_id'), ('workout_set_logs', 'athlete_id'), ('nutrition_plans', 'athlete_id'),
      ('nutrition_meals', 'athlete_id'), ('nutrition_anamnesis', 'athlete_id'),
      ('custom_exercises', 'user_id'), ('athletes', 'coach_id'), ('athlete_daily_logs', 'coach_id')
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
revoke execute on function public.export_my_data() from public, anon;
grant  execute on function public.export_my_data() to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Cancellazione dell'account
-- -----------------------------------------------------------------------------
-- `created_by` resta immutabile per i client, ma la cancellazione dell'autore deve poterlo
-- azzerare (on delete set null, eseguito dal proprietario della tabella). Prima il
-- trigger lo ripristinava e chi aveva creato anche una sola scheda non era cancellabile.
create or replace function public.tg_audit()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if (select auth.uid()) is not null then
      new.created_by := (select auth.uid());
    end if;
  else
    new.created_at := old.created_at;
    if new.created_by is not null or current_user in ('anon', 'authenticated') then
      new.created_by := old.created_by;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- I file vanno eliminati prima, dall'API Storage: qui si controlla solo che non ne
-- restino, perché dopo la cancellazione nessuno potrebbe più farlo.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _uid   uuid := (select auth.uid());
  _files boolean := false;
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  -- Due admin che si cancellano insieme non devono lasciare la piattaforma senza.
  perform pg_advisory_xact_lock(hashtextextended('delete_my_account', 0));
  if public.is_admin() and not exists (
    select 1 from public.user_roles where role = 'admin' and user_id <> _uid
  ) then
    raise exception 'Sei l''unico amministratore: nomina prima un altro admin.';
  end if;
  if to_regclass('storage.objects') is not null then
    execute $q$select exists (select 1 from storage.objects
      where bucket_id in ('progress-photos', 'avatars') and name like $1 || '/%')$q$ into _files using _uid::text;
    if _files then
      raise exception 'Alcune foto non sono state eliminate. Riprova.';
    end if;
  end if;

  delete from public.athletes where coach_id = _uid; -- senza foreign key verso gli utenti
  delete from auth.users where id = _uid;            -- il resto segue a cascata
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant  execute on function public.delete_my_account() to authenticated;
