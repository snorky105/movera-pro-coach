-- =============================================================================
-- Movera Pro Coach - Macrocicli, mesocicli e conteggio dei volumi.
-- Richiede: 20261217150000. Idempotente.
-- Per tornare indietro: supabase/rollback/20261223160000_training_cycles.down.sql
--
-- I mesocicli stanno dentro il macrociclo: si leggono e si salvano sempre insieme.
-- [{"id": uuid, "title": "...", "phase": "accumulo", "plan_id": uuid|null, "note": "..."|null,
--   "weeks": [{"volume": 100, "rpe": 8|null}, ...]}, ...]
-- `volume` è la percentuale delle serie scritte nella scheda collegata.
-- =============================================================================

create or replace function public.valid_mesocycles(_m jsonb)
returns boolean language plpgsql immutable set search_path = ''
as $$
declare
  _c jsonb;
  _w jsonb;
begin
  if jsonb_typeof(_m) is distinct from 'array' or jsonb_array_length(_m) not between 1 and 24 then
    return false;
  end if;
  for _c in select value from jsonb_array_elements(_m) loop
    if (_c ->> 'id')::uuid is null
      or coalesce(char_length(btrim(_c ->> 'title')), 0) not between 1 and 80
      or coalesce(_c ->> 'phase', '') not in ('accumulo', 'intensificazione', 'picco', 'mantenimento', 'scarico', 'libero')
      or coalesce(char_length(_c ->> 'note'), 0) > 500
      or jsonb_typeof(_c -> 'weeks') is distinct from 'array'
      or jsonb_array_length(_c -> 'weeks') not between 1 and 16 then
      return false;
    end if;
    perform (_c ->> 'plan_id')::uuid;
    for _w in select value from jsonb_array_elements(_c -> 'weeks') loop
      if coalesce((_w ->> 'volume')::numeric not between 10 and 200, true)
        or coalesce((_w ->> 'rpe')::numeric not between 1 and 10, false) then
        return false;
      end if;
    end loop;
  end loop;
  return true;
exception when others then
  return false; -- un numero o un id scritto male
end $$;
revoke execute on function public.valid_mesocycles(jsonb) from public, anon;
grant execute on function public.valid_mesocycles(jsonb) to authenticated, service_role;

create table if not exists public.macrocycles (
  id         uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 120),
  goal       text check (char_length(goal) <= 500),
  start_date date not null,
  mesocycles jsonb not null check (public.valid_mesocycles(mesocycles)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
create index if not exists idx_macrocycles_athlete on public.macrocycles (athlete_id, start_date);
create index if not exists idx_macrocycles_created_by on public.macrocycles (created_by);

drop trigger if exists trg_audit on public.macrocycles;
create trigger trg_audit before insert or update on public.macrocycles
  for each row execute function public.tg_audit();
drop trigger if exists trg_forbid_athlete_change on public.macrocycles;
create trigger trg_forbid_athlete_change before update on public.macrocycles
  for each row execute function public.tg_forbid_athlete_change();

revoke all on public.macrocycles from public, anon, authenticated;
grant select, insert, update, delete on public.macrocycles to authenticated;
grant all on public.macrocycles to service_role;
alter table public.macrocycles enable row level security;

-- Scrive il coach attivo. Leggono l'atleta e chi lo segue, nutrizionista compreso.
drop policy if exists macrocycles_select on public.macrocycles;
create policy macrocycles_select on public.macrocycles for select to authenticated
  using (athlete_id = (select auth.uid()) or athlete_id in (select public.my_athlete_ids()));
drop policy if exists macrocycles_insert on public.macrocycles;
create policy macrocycles_insert on public.macrocycles for insert to authenticated
  with check (athlete_id in (select public.my_athlete_ids('coaching')));
drop policy if exists macrocycles_update on public.macrocycles;
create policy macrocycles_update on public.macrocycles for update to authenticated
  using (athlete_id in (select public.my_athlete_ids('coaching')))
  with check (athlete_id in (select public.my_athlete_ids('coaching')));
drop policy if exists macrocycles_delete on public.macrocycles;
create policy macrocycles_delete on public.macrocycles for delete to authenticated
  using (athlete_id in (select public.my_athlete_ids('coaching')));
-- Senza abbonamento: sola lettura, come per le schede.
drop policy if exists billing_insert on public.macrocycles;
create policy billing_insert on public.macrocycles as restrictive for insert to authenticated
  with check ((select public.i_can_work()));
drop policy if exists billing_update on public.macrocycles;
create policy billing_update on public.macrocycles as restrictive for update to authenticated
  using (true) with check ((select public.i_can_work()));

-- -----------------------------------------------------------------------------
-- Come il coach conta le serie. Senza riga: un muscolo secondario vale mezza serie.
-- muscles: {"Tricipiti": 0.3}; targets: {"Petto": [10, 20]} serie a settimana.
-- -----------------------------------------------------------------------------
create table if not exists public.volume_settings (
  user_id    uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  secondary  numeric(3,2) not null default 0.5 check (secondary between 0 and 1),
  muscles    jsonb not null default '{}' check (jsonb_typeof(muscles) = 'object' and pg_column_size(muscles) < 2000),
  targets    jsonb not null default '{}' check (jsonb_typeof(targets) = 'object' and pg_column_size(targets) < 2000),
  updated_at timestamptz not null default now()
);
drop trigger if exists trg_updated_at on public.volume_settings;
create trigger trg_updated_at before update on public.volume_settings
  for each row execute function public.set_updated_at();
revoke all on public.volume_settings from public, anon, authenticated;
grant select, insert, update on public.volume_settings to authenticated;
grant all on public.volume_settings to service_role;
alter table public.volume_settings enable row level security;

-- L'atleta legge quelle del suo coach: deve vedere gli stessi numeri.
drop policy if exists volume_settings_select on public.volume_settings;
create policy volume_settings_select on public.volume_settings for select to authenticated
  using (user_id = (select auth.uid()) or user_id in (
    select a.professional_id from public.athlete_assignments a
    where a.athlete_id = (select auth.uid()) and a.assignment_type = 'coaching' and a.status = 'active'));
drop policy if exists volume_settings_insert on public.volume_settings;
create policy volume_settings_insert on public.volume_settings for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.has_role((select auth.uid()), 'coach')));
drop policy if exists volume_settings_update on public.volume_settings;
create policy volume_settings_update on public.volume_settings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
