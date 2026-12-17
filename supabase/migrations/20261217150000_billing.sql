-- =============================================================================
-- Movera Pro Coach - Abbonamenti di coach e nutrizionisti.
-- Richiede: 20261217140000. Idempotente.
--
-- Prova di 30 giorni senza carta, poi un piano. Senza prova né piano il professionista è
-- in sola lettura: rivede i dati dei suoi atleti ma non li modifica e non ne aggiunge.
-- Gli atleti non pagano. Lo stato dell'abbonamento lo scrive solo la Edge Function,
-- rileggendolo da Stripe; i numeri delle carte non passano mai da qui.
-- =============================================================================

create table if not exists public.billing_plans (
  id           text primary key,
  name         text not null,
  amount_cents integer not null check (amount_cents > 0), -- al mese, IVA esclusa
  max_athletes integer,                                   -- null = senza limite
  seats        integer not null default 1                 -- professionisti coperti, titolare compreso
);
insert into public.billing_plans (id, name, amount_cents, max_athletes, seats) values
  ('starter', 'Starter', 2900, 15, 1),
  ('pro', 'Pro', 5900, null, 1),
  ('studio', 'Studio', 12900, null, 5)
on conflict (id) do update set name = excluded.name, amount_cents = excluded.amount_cents,
  max_athletes = excluded.max_athletes, seats = excluded.seats;

create table if not exists public.billing_accounts (
  user_id                uuid primary key references auth.users(id) on delete cascade,
  trial_ends_at          timestamptz not null default now() + interval '30 days',
  stripe_customer_id     text unique,
  stripe_subscription_id text unique,
  plan                   text references public.billing_plans(id),
  status                 text,          -- stato di Stripe
  current_period_end     timestamptz,
  cancel_at_period_end   boolean not null default false,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

-- Professionisti coperti dal piano Studio di un collega. Non dà accesso ai dati reciproci.
create table if not exists public.studio_members (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references auth.users(id) on delete cascade,
  email      text not null check (email = lower(btrim(email)) and char_length(email) <= 320),
  member_id  uuid references auth.users(id) on delete cascade, -- null = deve ancora accettare
  created_at timestamptz not null default now(),
  unique (owner_id, email)
);
create unique index if not exists uq_studio_members_member on public.studio_members (member_id) where member_id is not null;
create index if not exists idx_studio_members_email on public.studio_members (email) where member_id is null;

alter table public.billing_plans enable row level security;
alter table public.billing_accounts enable row level security;
alter table public.studio_members enable row level security;
revoke all on public.billing_plans, public.billing_accounts, public.studio_members from public, anon, authenticated;
grant select on public.billing_accounts, public.studio_members to authenticated;
grant all on public.billing_plans, public.billing_accounts, public.studio_members to service_role;

drop policy if exists billing_accounts_select_own on public.billing_accounts;
create policy billing_accounts_select_own on public.billing_accounts
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists studio_members_select on public.studio_members;
create policy studio_members_select on public.studio_members
  for select to authenticated using ((select auth.uid()) in (owner_id, member_id));

-- -----------------------------------------------------------------------------
-- 1. Inizio della prova: quando si diventa coach o nutrizionista, una volta sola
-- -----------------------------------------------------------------------------
create or replace function public.tg_start_trial()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.billing_accounts (user_id) values (new.user_id) on conflict (user_id) do nothing;
  return null;
end $$;
revoke execute on function public.tg_start_trial() from public, anon, authenticated;
drop trigger if exists trg_start_trial on public.user_roles;
create trigger trg_start_trial after insert or update of role on public.user_roles
  for each row when (new.role in ('coach', 'nutrizionista')) execute function public.tg_start_trial();

insert into public.billing_accounts (user_id)
select distinct user_id from public.user_roles where role in ('coach', 'nutrizionista')
on conflict (user_id) do nothing;

-- -----------------------------------------------------------------------------
-- 2. Cosa può fare un professionista adesso
-- -----------------------------------------------------------------------------
-- past_due: il pagamento è fallito ma Stripe sta riprovando. Nel frattempo si lavora.
create or replace function public.billing_state(_user uuid)
returns table (source text, plan text, max_athletes integer)
language sql stable security definer set search_path = ''
as $$
  select s.source, s.plan, p.max_athletes
  from (
    select 1 as n, 'studio' as source, 'studio' as plan
    from public.studio_members m join public.billing_accounts o on o.user_id = m.owner_id
    where m.member_id = _user and o.plan = 'studio' and o.status in ('active', 'trialing', 'past_due')
    union all
    select 2, 'subscription', a.plan from public.billing_accounts a
    where a.user_id = _user and a.plan is not null and a.status in ('active', 'trialing', 'past_due')
    union all
    select 3, 'trial', null from public.billing_accounts a where a.user_id = _user and a.trial_ends_at > now()
    union all
    select 4, 'expired', null
  ) s
  left join public.billing_plans p on p.id = s.plan
  order by s.n limit 1
$$;

create or replace function public.professional_is_active(_user uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select source <> 'expired' from public.billing_state(_user) $$;

create or replace function public.i_can_work()
returns boolean language sql stable security definer set search_path = ''
as $$ select public.professional_is_active((select auth.uid())) $$;

-- Gli atleti in pausa contano: possono riattivarsi da soli in qualsiasi momento.
create or replace function public.billing_athlete_count(_user uuid, _except uuid default null)
returns integer language sql stable security definer set search_path = ''
as $$
  select count(distinct athlete_id)::int from public.athlete_assignments
  where professional_id = _user and status in ('active', 'paused') and athlete_id is distinct from _except
$$;

revoke execute on function public.billing_state(uuid), public.billing_athlete_count(uuid, uuid) from public, anon, authenticated;
grant execute on function public.billing_state(uuid), public.billing_athlete_count(uuid, uuid) to service_role;
revoke execute on function public.professional_is_active(uuid), public.i_can_work() from public, anon;
grant execute on function public.professional_is_active(uuid), public.i_can_work() to authenticated;

-- Errore se il professionista non può prendere un altro atleta.
create or replace function public.assert_can_add_athlete(_pro uuid, _athlete uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _s     record;
  _is_me boolean := (_pro is not distinct from (select auth.uid()));
begin
  -- Due atleti che accettano insieme non devono superare il limite.
  perform pg_advisory_xact_lock(hashtextextended('billing:' || _pro::text, 0));
  select * into _s from public.billing_state(_pro);
  if _s.source = 'expired' then
    raise exception '%', case when _is_me then 'Il periodo di prova è terminato: scegli un piano in Abbonamento.'
                              else 'Questo professionista al momento non può seguire nuovi atleti.' end;
  end if;
  if _s.max_athletes is not null and public.billing_athlete_count(_pro, _athlete) >= _s.max_athletes then
    raise exception '%', case when _is_me then format('Il tuo piano arriva a %s atleti: passa a Pro in Abbonamento.', _s.max_athletes)
                              else 'Questo professionista al momento non può seguire nuovi atleti.' end;
  end if;
end $$;
revoke execute on function public.assert_can_add_athlete(uuid, uuid) from public, anon, authenticated;

create or replace function public.tg_check_billing()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'assignment_invitations' then
    if new.professional_id = (select auth.uid()) then
      perform public.assert_can_add_athlete(new.professional_id, null);
    end if;
    return new;
  end if;

  if new.status = 'active' then
    if tg_op = 'INSERT' or old.status not in ('active', 'paused') then
      perform public.assert_can_add_athlete(new.professional_id, new.athlete_id);
    end if;
  -- Gli inviti che si trasformano in richieste alla registrazione dell'atleta non vanno
  -- controllati qui: un errore gli impedirebbe di iscriversi. Si controlla quando accetta.
  elsif tg_op = 'INSERT' and new.status = 'pending'
    and (new.professional_id = (select auth.uid()) or new.initiated_by = 'athlete') then
    perform public.assert_can_add_athlete(new.professional_id, new.athlete_id);
  end if;
  return new;
end $$;
revoke execute on function public.tg_check_billing() from public, anon, authenticated;
-- "zz": dopo trg_validate_assignment, che decide se il passaggio di stato è lecito.
drop trigger if exists trg_zz_billing on public.athlete_assignments;
create trigger trg_zz_billing before insert or update of status on public.athlete_assignments
  for each row execute function public.tg_check_billing();
drop trigger if exists trg_zz_billing on public.assignment_invitations;
create trigger trg_zz_billing before insert on public.assignment_invitations
  for each row execute function public.tg_check_billing();

-- Sola lettura. RESTRICTIVE: si somma alle policy esistenti. Eliminare resta possibile.
do $$
declare
  _t    text;
  _cond text := 'athlete_id = (select auth.uid()) or (select public.i_can_work())';
begin
  foreach _t in array array['body_measurements', 'workout_plans', 'workout_blocks', 'workout_exercises', 'planned_workouts',
    'nutrition_plans', 'nutrition_meals', 'nutrition_anamnesis', 'coaching_notes', 'nutrition_notes', 'appointments', 'workout_templates']
  loop
    if _t = 'workout_templates' then
      _cond := '(select public.i_can_work())';
    end if;
    execute format('drop policy if exists billing_insert on public.%I', _t);
    execute format('create policy billing_insert on public.%I as restrictive for insert to authenticated with check (%s)', _t, _cond);
    execute format('drop policy if exists billing_update on public.%I', _t);
    execute format('create policy billing_update on public.%I as restrictive for update to authenticated using (true) with check (%s)', _t, _cond);
  end loop;
  if to_regclass('storage.objects') is not null then
    _cond := 'bucket_id not in (''workout-files'', ''nutrition-files'') or (select public.i_can_work())';
    execute 'drop policy if exists billing_insert on storage.objects';
    execute format('create policy billing_insert on storage.objects as restrictive for insert to authenticated with check (%s)', _cond);
    execute 'drop policy if exists billing_update on storage.objects';
    execute format('create policy billing_update on storage.objects as restrictive for update to authenticated using (true) with check (%s)', _cond);
  end if;
end $$;

-- In vetrina solo chi può davvero prendere atleti.
drop policy if exists billing_select on public.professional_profiles;
create policy billing_select on public.professional_profiles as restrictive for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()) or public.professional_is_active(user_id));

-- -----------------------------------------------------------------------------
-- 3. Pagina Abbonamento
-- -----------------------------------------------------------------------------
create or replace function public.my_billing()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  _uid uuid := (select auth.uid());
  _s   record;
  _a   public.billing_accounts;
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  select * into _s from public.billing_state(_uid);
  select * into _a from public.billing_accounts where user_id = _uid;
  return jsonb_build_object(
    'source', _s.source, 'plan', _s.plan, 'max_athletes', _s.max_athletes,
    'athletes', public.billing_athlete_count(_uid),
    'trial_ends_at', _a.trial_ends_at,
    'has_customer', _a.stripe_customer_id is not null,
    'subscription', case when _a.status in ('active', 'trialing', 'past_due', 'unpaid', 'paused') then jsonb_build_object(
      'plan', _a.plan, 'status', _a.status, 'current_period_end', _a.current_period_end,
      'cancel_at_period_end', _a.cancel_at_period_end) end,
    'studio', (select jsonb_build_object('id', m.id, 'owner', coalesce(nullif(p.full_name, ''), 'un collega'))
               from public.studio_members m left join public.profiles p on p.id = m.owner_id where m.member_id = _uid),
    'invites', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'owner', coalesce(nullif(p.full_name, ''), 'un collega'))), '[]')
                from public.studio_members m
                join auth.users u on u.id = _uid and lower(u.email) = m.email and u.email_confirmed_at is not null
                left join public.profiles p on p.id = m.owner_id
                where m.member_id is null and m.owner_id <> _uid));
end $$;

create or replace function public.studio_add_member(_email text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _uid   uuid := (select auth.uid());
  _mail  text := lower(btrim(_email));
  _seats integer;
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  select p.seats into _seats from public.billing_accounts a join public.billing_plans p on p.id = a.plan
   where a.user_id = _uid and a.plan = 'studio' and a.status in ('active', 'trialing', 'past_due');
  if not found then
    raise exception 'Serve il piano Studio per aggiungere colleghi.' using errcode = '42501';
  end if;
  if _mail is null or char_length(_mail) > 320 or _mail !~ '^[^[:space:]@]+@[^[:space:]@]+$' then
    raise exception 'Email non valida.' using errcode = '22023';
  end if;
  if exists (select 1 from auth.users where id = _uid and lower(email) = _mail) then
    raise exception 'Sei già compreso nel piano.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('billing:' || _uid::text, 0));
  if (select count(*) from public.studio_members where owner_id = _uid and email <> _mail) >= _seats - 1 then
    raise exception 'Il piano Studio copre % professionisti, te compreso.', _seats;
  end if;
  insert into public.studio_members (owner_id, email) values (_uid, _mail) on conflict (owner_id, email) do nothing;
end $$;

create or replace function public.studio_accept(_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _uid uuid := (select auth.uid());
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if exists (select 1 from public.studio_members where member_id = _uid) then
    raise exception 'Fai già parte di uno studio: esci da quello prima di entrare in un altro.';
  end if;
  update public.studio_members m set member_id = _uid
    from auth.users u
   where m.id = _id and m.member_id is null and m.owner_id <> _uid
     and u.id = _uid and lower(u.email) = m.email and u.email_confirmed_at is not null;
  if not found then
    raise exception 'Invito non trovato.' using errcode = '42501';
  end if;
end $$;

-- Il titolare toglie un collega, il collega esce oppure rifiuta l'invito.
create or replace function public.studio_remove_member(_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  _uid uuid := (select auth.uid());
begin
  if _uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  delete from public.studio_members m
   where m.id = _id and (_uid in (m.owner_id, m.member_id) or (m.member_id is null and exists (
     select 1 from auth.users u where u.id = _uid and lower(u.email) = m.email and u.email_confirmed_at is not null)));
  if not found then
    raise exception 'Collega non trovato.' using errcode = '42501';
  end if;
end $$;

revoke execute on function public.my_billing(), public.studio_add_member(text), public.studio_accept(uuid),
  public.studio_remove_member(uuid) from public, anon;
grant execute on function public.my_billing(), public.studio_add_member(text), public.studio_accept(uuid),
  public.studio_remove_member(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Copia dei dati ed eliminazione dell'account
-- -----------------------------------------------------------------------------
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
      ('billing_accounts', 'user_id'), ('studio_members', 'owner_id'), ('studio_members', 'member_id'),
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
  -- L'app lo chiude prima di arrivare qui: eliminando l'account non si potrebbe più disdire.
  if exists (select 1 from public.billing_accounts where user_id = _uid
             and status in ('active', 'trialing', 'past_due', 'unpaid', 'paused')) then
    raise exception 'Hai un abbonamento attivo: riprova, oppure disdici prima in Abbonamento.';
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
