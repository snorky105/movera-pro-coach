-- =============================================================================
-- Movera Pro Coach - Nuovi prezzi, piano Plus e pagamento annuale.
-- Richiede: 20261217160000. Idempotente.
-- Per tornare indietro: supabase/rollback/20261223150000_plans_and_yearly.down.sql
--
-- Starter 19 euro, Plus 39 fino a 50 atleti, Pro 59 senza limiti. L'anno costa quanto
-- dieci mesi: lo calcola la Edge Function. Chi è già abbonato resta al prezzo di prima.
-- =============================================================================

insert into public.billing_plans (id, name, amount_cents, max_athletes, seats) values
  ('starter', 'Starter', 1900, 15, 1),
  ('plus', 'Plus', 3900, 50, 1),
  ('pro', 'Pro', 5900, null, 1)
on conflict (id) do update set name = excluded.name, amount_cents = excluded.amount_cents,
  max_athletes = excluded.max_athletes, seats = excluded.seats;

alter table public.billing_accounts add column if not exists billing_interval text not null default 'month';
alter table public.billing_accounts drop constraint if exists billing_accounts_interval_check;
alter table public.billing_accounts add constraint billing_accounts_interval_check check (billing_interval in ('month', 'year'));

-- Come prima, più l'intervallo di pagamento.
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
      'plan', _a.plan, 'seats', _a.seats, 'interval', _a.billing_interval, 'status', _a.status, 'current_period_end', _a.current_period_end,
      'cancel_at_period_end', _a.cancel_at_period_end) end,
    'studio', (select jsonb_build_object('id', m.id, 'owner', coalesce(nullif(p.full_name, ''), 'un collega'))
               from public.studio_members m left join public.profiles p on p.id = m.owner_id where m.member_id = _uid),
    'invites', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'owner', coalesce(nullif(p.full_name, ''), 'un collega'))), '[]')
                from public.studio_members m
                join auth.users u on u.id = _uid and lower(u.email) = m.email and u.email_confirmed_at is not null
                left join public.profiles p on p.id = m.owner_id
                where m.member_id is null and m.owner_id <> _uid));
end $$;

-- Come prima: il piano da consigliare non è più solo Pro.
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
    raise exception '%', case when _is_me then format('Il tuo piano arriva a %s atleti: scegli un piano più grande in Abbonamento.', _s.max_athletes)
                              else 'Questo professionista al momento non può seguire nuovi atleti.' end;
  end if;
end $$;
