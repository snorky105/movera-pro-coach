-- =============================================================================
-- Movera Pro Coach - Pagamenti dell'atleta al suo professionista.
-- Richiede: 20261224100000. Idempotente.
-- Per tornare indietro: supabase/rollback/20261224110000_athlete_payments.down.sql
--
-- L'atleta paga sul conto Stripe del professionista: i soldi non passano da Movera, che non
-- trattiene nulla. Conti e acquisti li scrive solo la Edge Function, rileggendoli da Stripe.
-- Se l'atleta non paga decide il professionista: solo un avviso, oppure schede e piani bloccati.
-- =============================================================================

create table if not exists public.payment_accounts (
  user_id           uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  stripe_account_id text unique,
  charges_enabled   boolean not null default false, -- può incassare
  details_submitted boolean not null default false, -- ha finito di compilare i dati su Stripe
  on_unpaid         text not null default 'notify' check (on_unpaid in ('notify', 'block')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table if not exists public.athlete_packages (
  id              uuid primary key default gen_random_uuid(),
  professional_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  type            public.assignment_type not null,
  title           text not null check (char_length(btrim(title)) between 1 and 100),
  description     text check (char_length(description) <= 500),
  amount_cents    integer not null check (amount_cents between 100 and 1000000), -- quello che paga l'atleta
  period_unit     text not null check (period_unit in ('month', 'week')),
  period_count    integer not null,
  renews          boolean not null, -- si rinnova da solo, oppure si paga una volta
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint athlete_packages_period check (period_count between 1 and case period_unit when 'month' then 12 else 52 end)
);
create index if not exists idx_athlete_packages_owner on public.athlete_packages (professional_id, type);
drop trigger if exists trg_updated_at on public.athlete_packages;
create trigger trg_updated_at before update on public.athlete_packages
  for each row execute function public.set_updated_at();

-- Titolo, prezzo e durata si copiano: cambiando il pacchetto, chi l'ha già comprato non cambia.
create table if not exists public.athlete_purchases (
  id                     uuid primary key default gen_random_uuid(),
  athlete_id             uuid references public.profiles(id) on delete set null,
  professional_id        uuid references public.profiles(id) on delete set null,
  package_id             uuid references public.athlete_packages(id) on delete set null,
  type                   public.assignment_type not null,
  title                  text not null,
  amount_cents           integer not null,
  period_unit            text not null,
  period_count           integer not null,
  renews                 boolean not null,
  -- pending: pagina di pagamento aperta e non conclusa; past_due: rinnovo non riuscito.
  status                 text not null default 'pending' check (status in ('pending', 'active', 'past_due', 'ended', 'refunded')),
  paid_at                timestamptz, -- primo pagamento
  paid_until             timestamptz, -- fino a quando ha pagato
  cancel_at_period_end   boolean not null default false,
  stripe_account_id      text not null,
  stripe_session_id      text unique,
  stripe_subscription_id text unique,
  stripe_customer_id     text,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index if not exists idx_athlete_purchases_athlete on public.athlete_purchases (athlete_id, professional_id);
create index if not exists idx_athlete_purchases_professional on public.athlete_purchases (professional_id, athlete_id);

-- Scelta del professionista per un singolo atleta. Nessuna riga = vale la sua regola generale.
create table if not exists public.athlete_access (
  professional_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  athlete_id      uuid not null references public.profiles(id) on delete cascade,
  type            public.assignment_type not null,
  access          text not null check (access in ('blocked', 'open')),
  created_at      timestamptz not null default now(),
  primary key (professional_id, athlete_id, type)
);
create index if not exists idx_athlete_access_athlete on public.athlete_access (athlete_id);

revoke all on public.payment_accounts, public.athlete_packages, public.athlete_purchases, public.athlete_access
  from public, anon, authenticated;
grant select, insert (on_unpaid), update (on_unpaid) on public.payment_accounts to authenticated;
grant select, delete, insert (type, title, description, amount_cents, period_unit, period_count, renews),
  update (title, description, amount_cents, period_unit, period_count, renews) on public.athlete_packages to authenticated;
grant select on public.athlete_purchases to authenticated;
grant select, delete, insert (athlete_id, type, access), update (access) on public.athlete_access to authenticated;
grant all on public.payment_accounts, public.athlete_packages, public.athlete_purchases, public.athlete_access to service_role;
alter table public.payment_accounts enable row level security;
alter table public.athlete_packages enable row level security;
alter table public.athlete_purchases enable row level security;
alter table public.athlete_access enable row level security;

-- L'atleta non legge il conto del professionista, ma deve sapere se può pagarlo.
create or replace function public.accepts_payments(_pro uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.payment_accounts where user_id = _pro and stripe_account_id is not null and charges_enabled) $$;

drop policy if exists payment_accounts_select on public.payment_accounts;
create policy payment_accounts_select on public.payment_accounts for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists payment_accounts_insert on public.payment_accounts;
create policy payment_accounts_insert on public.payment_accounts for insert to authenticated
  with check (user_id = (select auth.uid()) and ((select public.has_role((select auth.uid()), 'coach'))
    or (select public.has_role((select auth.uid()), 'nutrizionista'))));
drop policy if exists payment_accounts_update on public.payment_accounts;
create policy payment_accounts_update on public.payment_accounts for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists athlete_packages_select on public.athlete_packages;
create policy athlete_packages_select on public.athlete_packages for select to authenticated
  using (professional_id = (select auth.uid()) or (exists (
    select 1 from public.athlete_assignments a where a.athlete_id = (select auth.uid())
      and a.professional_id = athlete_packages.professional_id and a.assignment_type = athlete_packages.type and a.status = 'active')
    and public.accepts_payments(professional_id)));
drop policy if exists athlete_packages_insert on public.athlete_packages;
create policy athlete_packages_insert on public.athlete_packages for insert to authenticated
  with check (professional_id = (select auth.uid()) and case type
    when 'coaching' then (select public.has_role((select auth.uid()), 'coach'))
    else (select public.has_role((select auth.uid()), 'nutrizionista')) end);
drop policy if exists athlete_packages_update on public.athlete_packages;
create policy athlete_packages_update on public.athlete_packages for update to authenticated
  using (professional_id = (select auth.uid())) with check (professional_id = (select auth.uid()));
drop policy if exists athlete_packages_delete on public.athlete_packages;
create policy athlete_packages_delete on public.athlete_packages for delete to authenticated
  using (professional_id = (select auth.uid()));
-- Senza abbonamento a Movera: sola lettura.
drop policy if exists billing_insert on public.athlete_packages;
create policy billing_insert on public.athlete_packages as restrictive for insert to authenticated
  with check ((select public.i_can_work()));
drop policy if exists billing_update on public.athlete_packages;
create policy billing_update on public.athlete_packages as restrictive for update to authenticated
  using (true) with check ((select public.i_can_work()));

drop policy if exists athlete_purchases_select on public.athlete_purchases;
create policy athlete_purchases_select on public.athlete_purchases for select to authenticated
  using ((select auth.uid()) in (athlete_id, professional_id));

drop policy if exists athlete_access_select on public.athlete_access;
create policy athlete_access_select on public.athlete_access for select to authenticated
  using ((select auth.uid()) in (athlete_id, professional_id));
drop policy if exists athlete_access_insert on public.athlete_access;
create policy athlete_access_insert on public.athlete_access for insert to authenticated
  with check (professional_id = (select auth.uid()) and exists (
    select 1 from public.athlete_assignments a where a.professional_id = (select auth.uid())
      and a.athlete_id = athlete_access.athlete_id and a.assignment_type = athlete_access.type and a.status <> 'pending'));
drop policy if exists athlete_access_update on public.athlete_access;
create policy athlete_access_update on public.athlete_access for update to authenticated
  using (professional_id = (select auth.uid())) with check (professional_id = (select auth.uid()));
drop policy if exists athlete_access_delete on public.athlete_access;
create policy athlete_access_delete on public.athlete_access for delete to authenticated
  using (professional_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- Chi è in regola e chi è bloccato
-- -----------------------------------------------------------------------------
-- Il blocco automatico riguarda solo chi ha già comprato un pacchetto, e scatta tre giorni dopo
-- la scadenza: chi paga in altro modo non viene mai bloccato da solo.
create or replace function public.payment_state(_pro uuid, _athlete uuid)
returns table (professional_id uuid, athlete_id uuid, type public.assignment_type,
  paid_until timestamptz, access text, blocked boolean)
language sql stable security definer set search_path = ''
as $$
  with p as (
    select x.professional_id, x.athlete_id, x.type, max(x.paid_until) as paid_until
    from public.athlete_purchases x
    where x.paid_at is not null and x.professional_id is not null and x.athlete_id is not null
      and (_pro is null or x.professional_id = _pro) and (_athlete is null or x.athlete_id = _athlete)
    group by 1, 2, 3
  ), o as (
    select x.professional_id, x.athlete_id, x.type, x.access from public.athlete_access x
    where (_pro is null or x.professional_id = _pro) and (_athlete is null or x.athlete_id = _athlete)
  )
  select professional_id, athlete_id, type, p.paid_until, o.access,
    case o.access when 'blocked' then true when 'open' then false
      else coalesce(p.paid_until < now() - interval '3 days', false)
        and exists (select 1 from public.payment_accounts a where a.user_id = professional_id and a.on_unpaid = 'block') end
  from p full join o using (professional_id, athlete_id, type)
$$;

-- Per l'atleta: i professionisti che al momento gli hanno sospeso schede o piani.
create or replace function public.my_blockers(_type public.assignment_type)
returns setof uuid language sql stable security definer set search_path = ''
as $$ select s.professional_id from public.payment_state(null, (select auth.uid())) s where s.blocked and s.type = _type $$;

create or replace function public.my_blocks()
returns table (professional_id uuid, type public.assignment_type, name text)
language sql stable security definer set search_path = ''
as $$
  select s.professional_id, s.type, coalesce(nullif(btrim(b.name), ''), p.full_name)
  from public.payment_state(null, (select auth.uid())) s
  join public.profiles p on p.id = s.professional_id
  left join public.professional_brands b on b.user_id = s.professional_id
  where s.blocked
$$;

-- Per il professionista: tutti i suoi atleti, anche quelli che non hanno mai pagato da qui.
create or replace function public.my_athlete_payments()
returns table (athlete_id uuid, type public.assignment_type, name text, linked boolean,
  paid_until timestamptz, access text, blocked boolean)
language sql stable security definer set search_path = ''
as $$
  with s as (select * from public.payment_state((select auth.uid()), null)),
  a as (
    select x.athlete_id, x.assignment_type as type, x.status in ('active', 'paused') as linked
    from public.athlete_assignments x where x.professional_id = (select auth.uid()) and x.status <> 'pending'
  )
  select k.athlete_id, k.type, p.full_name, coalesce(a.linked, false), s.paid_until, s.access, coalesce(s.blocked, false)
  from (select a.athlete_id, a.type from a where a.linked union select s.athlete_id, s.type from s) k
  join public.profiles p on p.id = k.athlete_id
  left join a on a.athlete_id = k.athlete_id and a.type = k.type
  left join s on s.athlete_id = k.athlete_id and s.type = k.type
  order by p.full_name
$$;

revoke execute on function public.payment_state(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.accepts_payments(uuid), public.my_blockers(public.assignment_type),
  public.my_blocks(), public.my_athlete_payments() from public, anon;
grant execute on function public.accepts_payments(uuid), public.my_blockers(public.assignment_type),
  public.my_blocks(), public.my_athlete_payments() to authenticated;

-- Il blocco sta qui e non nelle pagine. Esercizi, giornate e pasti seguono: le loro policy
-- passano dal piano. Allenamenti registrati, misure e diario restano sempre dell'atleta.
drop policy if exists payment_block on public.workout_plans;
create policy payment_block on public.workout_plans as restrictive for select to authenticated
  using (athlete_id <> (select auth.uid()) or created_by is null
    or created_by not in (select public.my_blockers('coaching')));
drop policy if exists payment_block on public.nutrition_plans;
create policy payment_block on public.nutrition_plans as restrictive for select to authenticated
  using (athlete_id <> (select auth.uid()) or created_by is null
    or created_by not in (select public.my_blockers('nutrition')));

-- -----------------------------------------------------------------------------
-- Un rinnovo non deve sopravvivere al rapporto
-- -----------------------------------------------------------------------------
create or replace function public.tg_no_renewal_left()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'profiles' then
    if exists (select 1 from public.athlete_purchases p where old.id in (p.athlete_id, p.professional_id)
               and p.renews and p.status in ('active', 'past_due') and not p.cancel_at_period_end) then
      raise exception 'Ci sono pacchetti che si rinnovano: disdici prima i rinnovi da Pagamenti.';
    end if;
    return old;
  end if;
  if exists (select 1 from public.athlete_purchases p where p.athlete_id = new.athlete_id
             and p.professional_id = new.professional_id and p.type = new.assignment_type
             and p.renews and p.status in ('active', 'past_due') and not p.cancel_at_period_end) then
    raise exception 'C''è un pacchetto che si rinnova: disdici prima il rinnovo da Pagamenti.';
  end if;
  return new;
end $$;
drop trigger if exists trg_no_renewal_left on public.athlete_assignments;
create trigger trg_no_renewal_left before update of status on public.athlete_assignments
  for each row when (new.status = 'ended' and old.status <> 'ended') execute function public.tg_no_renewal_left();
drop trigger if exists trg_no_renewal_left on public.profiles;
create trigger trg_no_renewal_left before delete on public.profiles
  for each row execute function public.tg_no_renewal_left();

-- -----------------------------------------------------------------------------
-- Avvisi
-- -----------------------------------------------------------------------------
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'workout.activated', 'nutrition.activated', 'schedule.updated',
  'appointment.created', 'appointment.updated', 'appointment.cancelled',
  'questionnaire.sent', 'questionnaire.submitted',
  'payment.received', 'payment.failed', 'payment.due'));

create or replace function public.tg_notify_purchase()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.athlete_id is null or new.professional_id is null then
    return null;
  end if;
  if new.paid_at is not null and old.paid_at is null then
    insert into public.notifications (user_id, actor_id, kind, entity_id, detail)
    values (new.professional_id, new.athlete_id, 'payment.received', new.id, new.title);
  end if;
  if new.status = 'past_due' and old.status <> 'past_due' then
    insert into public.notifications (user_id, actor_id, kind, entity_id, detail)
    values (new.professional_id, new.athlete_id, 'payment.failed', new.id, new.title),
           (new.athlete_id, new.professional_id, 'payment.due', new.id, new.title);
  end if;
  return null;
end $$;
drop trigger if exists trg_notify on public.athlete_purchases;
create trigger trg_notify after update on public.athlete_purchases
  for each row execute function public.tg_notify_purchase();
revoke execute on function public.tg_notify_purchase(), public.tg_no_renewal_left() from public, anon, authenticated;

-- L'amministratore che elimina un account deve prima fermare i rinnovi.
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
                            and coalesce(status, '') not in ('canceled', 'incomplete_expired')),
    'renewals', exists (select 1 from public.athlete_purchases p where _user_id in (p.athlete_id, p.professional_id)
                        and p.renews and p.status in ('active', 'past_due') and not p.cancel_at_period_end)
  );
end $$;

-- Copia dei propri dati: come prima, più pacchetti e pagamenti.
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
      ('workout_exercises', 'athlete_id'), ('workout_set_logs', 'athlete_id'), ('performance_tests', 'athlete_id'), ('sport_sessions', 'athlete_id'),
      ('nutrition_plans', 'athlete_id'), ('nutrition_days', 'athlete_id'), ('nutrition_meals', 'athlete_id'),
      ('nutrition_meal_items', 'athlete_id'), ('shopping_lists', 'athlete_id'), ('nutrition_anamnesis', 'athlete_id'),
      ('foods', 'created_by'), ('recipes', 'created_by'), ('nutrition_templates', 'created_by'),
      ('custom_exercises', 'user_id'), ('workout_templates', 'created_by'),
      ('planned_workouts', 'athlete_id'), ('appointments', 'athlete_id'), ('appointments', 'professional_id'),
      ('notifications', 'user_id'),
      ('macrocycles', 'athlete_id'), ('volume_settings', 'user_id'), ('professional_brands', 'user_id'),
      ('questionnaires', 'athlete_id'), ('questionnaire_templates', 'created_by'),
      ('payment_accounts', 'user_id'), ('athlete_packages', 'professional_id'),
      ('athlete_purchases', 'athlete_id'), ('athlete_purchases', 'professional_id'),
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
