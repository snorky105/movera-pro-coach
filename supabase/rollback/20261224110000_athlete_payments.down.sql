-- Annulla 20261224110000: pacchetti, acquisti e blocchi si perdono. I rinnovi attivi restano su
-- Stripe e vanno disdetti da lì.
drop policy if exists payment_block on public.workout_plans;
drop policy if exists payment_block on public.nutrition_plans;
drop trigger if exists trg_no_renewal_left on public.athlete_assignments;
drop trigger if exists trg_no_renewal_left on public.profiles;
drop table if exists public.athlete_access;
drop table if exists public.athlete_purchases;
drop table if exists public.athlete_packages;
drop table if exists public.payment_accounts;
drop function if exists public.my_athlete_payments();
drop function if exists public.my_blocks();
drop function if exists public.my_blockers(public.assignment_type);
drop function if exists public.payment_state(uuid, uuid);
drop function if exists public.accepts_payments(uuid);
drop function if exists public.tg_notify_purchase();
drop function if exists public.tg_no_renewal_left();

delete from public.notifications where kind like 'payment.%';
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'workout.activated', 'nutrition.activated', 'schedule.updated',
  'appointment.created', 'appointment.updated', 'appointment.cancelled',
  'questionnaire.sent', 'questionnaire.submitted'));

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
                            and coalesce(status, '') not in ('canceled', 'incomplete_expired'))
  );
end $$;

-- Copia dei propri dati: come prima, più i questionari.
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
