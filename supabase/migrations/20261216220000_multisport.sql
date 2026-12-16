-- =============================================================================
-- Movera Pro Coach - Multisport: sport seguiti e specializzazioni del coach, sport
-- delle schede di allenamento.
-- Richiede: 20261216160000, 20261216180000, 20261216190000. Idempotente.
--
-- Per aggiungere uno sport basta una riga:
--   insert into public.sports (id, name) values ('padel', 'Padel');
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Catalogo
-- -----------------------------------------------------------------------------
create table if not exists public.sports (
  id   text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name text not null unique check (char_length(btrim(name)) between 2 and 60)
);

insert into public.sports (id, name) values
  ('bodybuilding', 'Bodybuilding'), ('powerlifting', 'Powerlifting'), ('weightlifting', 'Pesistica olimpica'),
  ('crossfit', 'CrossFit'), ('hyrox', 'Hyrox'), ('calisthenics', 'Calisthenics'),
  ('functional', 'Allenamento funzionale'), ('running', 'Running'), ('trail-running', 'Trail running'),
  ('athletics', 'Atletica leggera'), ('cycling', 'Ciclismo'), ('swimming', 'Nuoto'), ('triathlon', 'Triathlon'),
  ('football', 'Calcio'), ('basketball', 'Basket'), ('volleyball', 'Pallavolo'), ('rugby', 'Rugby'),
  ('tennis', 'Tennis'), ('padel', 'Padel'), ('combat', 'Sport da combattimento'), ('gymnastics', 'Ginnastica'),
  ('climbing', 'Arrampicata'), ('skiing', 'Sci'), ('yoga-pilates', 'Yoga e Pilates')
on conflict do nothing;

revoke all on public.sports from public, anon, authenticated;
grant select on public.sports to authenticated;
grant all on public.sports to service_role;
alter table public.sports enable row level security;
drop policy if exists sports_select on public.sports;
create policy sports_select on public.sports for select to authenticated using (true);

-- -----------------------------------------------------------------------------
-- 2. Sport del coach
-- -----------------------------------------------------------------------------
alter table public.professional_profiles
  add column if not exists sports             text[] not null default '{}',
  add column if not exists specialized_sports text[] not null default '{}';

alter table public.professional_profiles drop constraint if exists professional_profiles_sports;
alter table public.professional_profiles add constraint professional_profiles_sports check (
  (role_type = 'coach' or cardinality(sports) = 0)
  and cardinality(sports) <= 20
  and specialized_sports <@ sports); -- ci si specializza solo in sport che si seguono

-- Gli elementi di un array non possono avere una foreign key.
create or replace function public.tg_check_sports()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.sports := array(select distinct s from unnest(new.sports) s order by s);
  new.specialized_sports := array(select distinct s from unnest(new.specialized_sports) s order by s);
  if exists (select 1 from unnest(new.sports) s where not exists (select 1 from public.sports c where c.id = s)) then
    raise exception 'unknown sport' using errcode = '23503';
  end if;
  return new;
end $$;
revoke execute on function public.tg_check_sports() from public, anon, authenticated;

drop trigger if exists trg_check_sports on public.professional_profiles;
create trigger trg_check_sports before insert or update of sports, specialized_sports
  on public.professional_profiles for each row execute function public.tg_check_sports();

grant insert (sports, specialized_sports), update (sports, specialized_sports)
  on public.professional_profiles to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Sport della scheda (facoltativo)
-- -----------------------------------------------------------------------------
alter table public.workout_plans add column if not exists sport text references public.sports(id);
create index if not exists idx_workout_plans_sport on public.workout_plans (sport);

-- Come in 20261216160000, più il campo `sport`.
create or replace function public.save_workout_plan(_athlete_id uuid, _plan jsonb)
returns uuid language plpgsql set search_path = ''
as $$
declare
  _id     uuid := nullif(_plan ->> 'id', '')::uuid;
  _block  record;
  _ex     record;
  _bid    uuid;
  _eid    uuid;
  _blocks uuid[] := '{}';
  _exs    uuid[] := '{}';
begin
  if _id is null then
    insert into public.workout_plans (athlete_id, title, description, start_date, end_date, sport)
    values (_athlete_id, _plan ->> 'title', _plan ->> 'description',
            (_plan ->> 'start_date')::date, (_plan ->> 'end_date')::date, nullif(_plan ->> 'sport', ''))
    returning id into _id;
  else
    update public.workout_plans
       set title = _plan ->> 'title', description = _plan ->> 'description',
           start_date = (_plan ->> 'start_date')::date, end_date = (_plan ->> 'end_date')::date,
           -- Una versione dell'app che non conosce il campo non lo azzera.
           sport = case when _plan ? 'sport' then nullif(_plan ->> 'sport', '') else sport end
     where id = _id and athlete_id = _athlete_id;
    if not found then
      raise exception 'workout plan not found or not editable' using errcode = '42501';
    end if;
  end if;

  for _block in
    select t.v, (t.n - 1)::int as pos
    from jsonb_array_elements(coalesce(_plan -> 'blocks', '[]'::jsonb)) with ordinality as t(v, n)
  loop
    _bid := coalesce(nullif(_block.v ->> 'id', '')::uuid, gen_random_uuid());
    insert into public.workout_blocks as b (id, plan_id, athlete_id, position, title, notes)
    values (_bid, _id, _athlete_id, _block.pos, _block.v ->> 'title', _block.v ->> 'notes')
    on conflict (id) do update
      set position = excluded.position, title = excluded.title, notes = excluded.notes
      where b.plan_id = excluded.plan_id;
    if not found then
      raise exception 'block does not belong to this plan' using errcode = '42501';
    end if;
    _blocks := _blocks || _bid;

    for _ex in
      select t.v, (t.n - 1)::int as pos
      from jsonb_array_elements(coalesce(_block.v -> 'exercises', '[]'::jsonb)) with ordinality as t(v, n)
    loop
      _eid := coalesce(nullif(_ex.v ->> 'id', '')::uuid, gen_random_uuid());
      insert into public.workout_exercises as e
        (id, block_id, athlete_id, position, exercise_name, sets, reps, load_kg, rest_seconds, rpe, notes)
      values (_eid, _bid, _athlete_id, _ex.pos, _ex.v ->> 'exercise_name', (_ex.v ->> 'sets')::smallint,
              _ex.v ->> 'reps', (_ex.v ->> 'load_kg')::numeric, (_ex.v ->> 'rest_seconds')::int,
              (_ex.v ->> 'rpe')::numeric, _ex.v ->> 'notes')
      on conflict (id) do update
        set position = excluded.position, exercise_name = excluded.exercise_name, sets = excluded.sets,
            reps = excluded.reps, load_kg = excluded.load_kg, rest_seconds = excluded.rest_seconds,
            rpe = excluded.rpe, notes = excluded.notes
        where e.block_id = excluded.block_id;
      if not found then
        raise exception 'exercise does not belong to this block' using errcode = '42501';
      end if;
      _exs := _exs || _eid;
    end loop;
  end loop;

  delete from public.workout_exercises e
   using public.workout_blocks b
   where b.id = e.block_id and b.plan_id = _id and e.id <> all (_exs);
  delete from public.workout_blocks where plan_id = _id and id <> all (_blocks);
  return _id;
end $$;
