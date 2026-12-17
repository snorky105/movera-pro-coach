-- =============================================================================
-- Movera Pro Coach - Scelta del ruolo al primo accesso.
-- Richiede: 20261216120000, 20261216150000. Idempotente.
--
-- Chi si registra con Google non indica un ruolo: prima diventava sempre atleta.
-- Ora resta senza ruolo e lo sceglie al primo accesso, una volta sola.
-- =============================================================================

-- Chi deve ancora scegliere. Non basta "non ha ruoli": chi li ha persi per decisione
-- di un admin potrebbe riassegnarseli da solo.
create table if not exists public.pending_role_choices (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.pending_role_choices enable row level security;
revoke all on public.pending_role_choices from public, anon, authenticated;
grant select on public.pending_role_choices to authenticated;
grant all on public.pending_role_choices to service_role;

drop policy if exists pending_role_choices_select_own on public.pending_role_choices;
create policy pending_role_choices_select_own on public.pending_role_choices
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  _meta_role text := new.raw_user_meta_data ->> 'role';
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture', '')
  )
  on conflict (id) do nothing;

  if _meta_role in ('coach', 'atleta', 'nutrizionista') then
    insert into public.user_roles (user_id, role) values (new.id, _meta_role::public.app_role)
    on conflict (user_id, role) do nothing;
  else
    insert into public.pending_role_choices (user_id) values (new.id)
    on conflict (user_id) do nothing;
  end if;

  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create or replace function public.choose_initial_role(_role public.app_role)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _uid uuid := (select auth.uid());
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if _role is null or _role not in ('coach', 'atleta', 'nutrizionista') then
    raise exception 'role not allowed' using errcode = '42501';
  end if;

  -- Il DELETE consuma la scelta: due richieste insieme non assegnano due ruoli.
  delete from public.pending_role_choices where user_id = _uid;
  if not found then
    raise exception 'role already chosen' using errcode = '42501';
  end if;

  -- Un admin può avergli già dato un ruolo nel frattempo: in quel caso vale quello.
  if not exists (select 1 from public.user_roles where user_id = _uid) then
    insert into public.user_roles (user_id, role) values (_uid, _role);
  end if;
end $$;
revoke execute on function public.choose_initial_role(public.app_role) from public, anon;
grant  execute on function public.choose_initial_role(public.app_role) to authenticated;
