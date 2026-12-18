-- =============================================================================
-- Movera Pro Coach - Esercizi preferiti, proposti per primi mentre si scrive una scheda.
-- Idempotente. La libreria comune sta nel codice: il preferito si riconosce dal nome.
-- Per tornare indietro: supabase/rollback/20261218160000_exercise_favorites.down.sql
-- =============================================================================

create table if not exists public.exercise_favorites (
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name       text not null check (name = btrim(name) and length(name) between 1 and 200),
  created_at timestamptz not null default now(),
  primary key (user_id, name)
);
revoke all on public.exercise_favorites from public, anon, authenticated;
grant select, insert, delete on public.exercise_favorites to authenticated;
grant all on public.exercise_favorites to service_role;
alter table public.exercise_favorites enable row level security;

-- Ognuno vede e cambia solo i propri.
drop policy if exists exercise_favorites_select on public.exercise_favorites;
create policy exercise_favorites_select on public.exercise_favorites for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists exercise_favorites_insert on public.exercise_favorites;
create policy exercise_favorites_insert on public.exercise_favorites for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists exercise_favorites_delete on public.exercise_favorites;
create policy exercise_favorites_delete on public.exercise_favorites for delete to authenticated
  using (user_id = (select auth.uid()));
