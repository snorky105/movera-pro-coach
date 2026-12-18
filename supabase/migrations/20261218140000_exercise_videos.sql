-- =============================================================================
-- Movera Pro Coach - Video dell'esecuzione: link esterno e file caricato dal coach.
-- Richiede: 20261218130000. Idempotente.
--
--   1. Colonne in scheda e libreria personale (video_url della scheda c'era già, mai usata)
--   2. Bucket privato exercise-videos: 50 MB, MP4/WebM/MOV, file in <id del coach>/<uuid>.<ext>
--   3. Salvataggio della scheda, video non più usati, eliminazione dell'account
-- Per tornare indietro: supabase/rollback/20261218140000_exercise_videos.down.sql
-- =============================================================================

-- ---------- 1. colonne -------------------------------------------------------
alter table public.workout_exercises add column if not exists video_path text;
alter table public.custom_exercises
  add column if not exists video_url  text,
  add column if not exists video_path text;
do $$
declare t text;
begin
  foreach t in array array['workout_exercises', 'custom_exercises'] loop
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_video_url_check');
    execute format($q$alter table public.%I add constraint %I check (
      video_url ~ '^https?://' and char_length(video_url) <= 500)$q$, t, t || '_video_url_check');
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_video_path_check');
    execute format($q$alter table public.%I add constraint %I check (
      video_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(mp4|webm|mov)$')$q$, t, t || '_video_path_check');
  end loop;
end $$;
create index if not exists idx_workout_exercises_video on public.workout_exercises (video_path) where video_path is not null;

-- ---------- 2. file ----------------------------------------------------------
do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'Storage assente: bucket exercise-videos non creato';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('exercise-videos', 'exercise-videos', false, 52428800, array['video/mp4', 'video/webm', 'video/quicktime'])
  on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

  -- Il video lo vede chi vede una scheda che lo usa: sulla sottoquery valgono le RLS della scheda.
  execute 'drop policy if exists exercise_videos_select on storage.objects';
  execute $p$create policy exercise_videos_select on storage.objects for select to authenticated
    using (bucket_id = 'exercise-videos' and ((storage.foldername(name))[1] = (select auth.uid())::text
      or exists (select 1 from public.workout_exercises e where e.video_path = storage.objects.name)))$p$;
  execute 'drop policy if exists exercise_videos_insert on storage.objects';
  execute $p$create policy exercise_videos_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'exercise-videos' and (storage.foldername(name))[1] = (select auth.uid())::text
      and (select public.has_role((select auth.uid()), 'coach')) and (select public.i_can_work()))$p$;
  execute 'drop policy if exists exercise_videos_delete on storage.objects';
  execute $p$create policy exercise_videos_delete on storage.objects for delete to authenticated
    using (bucket_id = 'exercise-videos' and (storage.foldername(name))[1] = (select auth.uid())::text)$p$;
end $$;

-- ---------- 3. funzioni ------------------------------------------------------
create or replace function public.save_exercise_details(_id uuid, _v jsonb)
returns void language sql set search_path = ''
as $$
  update public.workout_exercises e set
    muscle = case when _v ? 'muscle' then _v ->> 'muscle' else e.muscle end,
    secondary_muscles = case
      when not _v ? 'muscle' then e.secondary_muscles
      when jsonb_typeof(_v -> 'secondary_muscles') = 'array' then array(select jsonb_array_elements_text(_v -> 'secondary_muscles'))
    end,
    -- Un'app non aggiornata salva solo i secondi: un testo rimasto da prima potrebbe contraddirli.
    rest = nullif(btrim(_v ->> 'rest'), ''),
    techniques = case when _v ? 'techniques' then array(select jsonb_array_elements_text(_v -> 'techniques')) else e.techniques end,
    technique_note = case when _v ? 'techniques' then nullif(btrim(_v ->> 'technique_note'), '') else e.technique_note end,
    continues = coalesce((_v ->> 'continues')::boolean, e.continues),
    video_url = case when _v ? 'video_url' then nullif(btrim(_v ->> 'video_url'), '') else e.video_url end,
    video_path = case when _v ? 'video_url' then _v ->> 'video_path' else e.video_path end
  where e.id = _id
$$;

-- Video di chi chiama che nessuno usa più. Un giorno di margine: una scheda può essere ancora aperta.
create or replace function public.unused_exercise_videos()
returns text[] language plpgsql stable security definer set search_path = ''
as $$
declare
  _uid   uuid := (select auth.uid());
  _paths text[];
begin
  if to_regclass('storage.objects') is null then return '{}'; end if;
  execute $q$
    select array(
      select o.name from storage.objects o
      where o.bucket_id = 'exercise-videos' and o.name like $1 || '/%' and o.created_at < now() - interval '1 day'
        and not exists (select 1 from public.workout_exercises e where e.video_path = o.name)
        and not exists (select 1 from public.custom_exercises c where c.video_path = o.name)
        and not exists (select 1 from public.workout_templates t where strpos(t.blocks::text, o.name) > 0)
      order by o.created_at limit 100)$q$ into _paths using _uid::text;
  return _paths;
end $$;
revoke execute on function public.unused_exercise_videos() from public, anon;
grant execute on function public.unused_exercise_videos() to authenticated;

-- Come in 20261217150000_billing.sql, con i video tra i file da eliminare prima.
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
  -- L'app lo chiude prima di arrivare qui: eliminando l'account non si potrebbe più disdire.
  if exists (select 1 from public.billing_accounts where user_id = _uid
             and status in ('active', 'trialing', 'past_due', 'unpaid', 'paused')) then
    raise exception 'Hai un abbonamento attivo: riprova, oppure disdici prima in Abbonamento.';
  end if;
  if to_regclass('storage.objects') is not null then
    execute $q$select exists (select 1 from storage.objects
      where bucket_id in ('progress-photos', 'avatars', 'exercise-videos') and name like $1 || '/%')$q$ into _files using _uid::text;
    if _files then
      raise exception 'Alcuni file non sono stati eliminati. Riprova.';
    end if;
  end if;

  delete from auth.users where id = _uid;            -- il resto segue a cascata
end $$;
