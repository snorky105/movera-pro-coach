-- =============================================================================
-- Movera Pro Coach - Piano Studio con numero di professionisti a scelta.
-- Richiede: 20261217150000. Idempotente.
--
-- 149 euro con 3 professionisti, 39 per ognuno in più, 29 dall'undicesimo. Il numero
-- comprato è la quantità dell'abbonamento Stripe e lo scrive solo la Edge Function.
-- =============================================================================

alter table public.billing_plans
  add column if not exists extra_cents      integer, -- per ogni professionista oltre a `seats`; null = numero fisso
  add column if not exists discount_after   integer, -- dopo questo numero vale discount_cents
  add column if not exists discount_cents   integer,
  add column if not exists max_seats        integer not null default 1;
update public.billing_plans set amount_cents = 14900, seats = 3, extra_cents = 3900,
  discount_after = 10, discount_cents = 2900, max_seats = 20 where id = 'studio';

alter table public.billing_accounts add column if not exists seats integer not null default 1 check (seats > 0);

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
    'members', (select count(*) from public.studio_members where owner_id = _uid),
    'trial_ends_at', _a.trial_ends_at,
    'has_customer', _a.stripe_customer_id is not null,
    'subscription', case when _a.status in ('active', 'trialing', 'past_due', 'unpaid', 'paused') then jsonb_build_object(
      'plan', _a.plan, 'seats', _a.seats, 'status', _a.status, 'current_period_end', _a.current_period_end,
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
  perform pg_advisory_xact_lock(hashtextextended('billing:' || _uid::text, 0));
  select a.seats into _seats from public.billing_accounts a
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
  if (select count(*) from public.studio_members where owner_id = _uid and email <> _mail) >= _seats - 1 then
    raise exception 'Il tuo piano copre % professionisti, te compreso: aumenta il numero nel piano Studio.', _seats;
  end if;
  insert into public.studio_members (owner_id, email) values (_uid, _mail) on conflict (owner_id, email) do nothing;
end $$;
