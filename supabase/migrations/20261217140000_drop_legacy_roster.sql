-- =============================================================================
-- Movera Pro Coach - Elimina il vecchio elenco atleti tenuto a mano.
-- Richiede: 20261217130000. Idempotente.
--
-- Conteneva dati sanitari di persone senza account, che non possono dare il consenso.
-- =============================================================================

-- Se ci sono ancora dati la migrazione si ferma: vanno esportati o eliminati con una scelta esplicita.
do $$
declare
  _t text;
  _used boolean;
begin
  foreach _t in array array['athlete_daily_logs', 'athletes'] loop
    if to_regclass('public.' || _t) is not null then
      execute format('select exists (select 1 from public.%I)', _t) into _used;
      if _used then
        raise exception 'public.% contiene ancora dati', _t;
      end if;
    end if;
  end loop;
end $$;

-- Le due funzioni qui sotto cambiano solo perché non citano più le tabelle eliminate.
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
      ('profiles', 'id'), ('user_roles', 'user_id'), ('professional_profiles', 'user_id'), ('health_consents', 'user_id'),
      ('athlete_assignments', 'athlete_id'), ('athlete_assignments', 'professional_id'),
      ('assignment_invitations', 'professional_id'),
      ('check_ins', 'athlete_id'), ('body_measurements', 'athlete_id'), ('journal_entries', 'athlete_id'),
      ('food_diary_entries', 'athlete_id'), ('workout_plans', 'athlete_id'), ('workout_blocks', 'athlete_id'),
      ('workout_exercises', 'athlete_id'), ('workout_set_logs', 'athlete_id'), ('nutrition_plans', 'athlete_id'),
      ('nutrition_meals', 'athlete_id'), ('nutrition_anamnesis', 'athlete_id'),
      ('custom_exercises', 'user_id'), ('workout_templates', 'created_by'),
      ('planned_workouts', 'athlete_id'), ('appointments', 'athlete_id'), ('appointments', 'professional_id'),
      ('notifications', 'user_id'),
      ('coaching_notes', 'created_by'), ('nutrition_notes', 'created_by')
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

  delete from auth.users where id = _uid;            -- il resto segue a cascata
end $$;

drop table if exists public.athlete_daily_logs;
drop table if exists public.athletes;
