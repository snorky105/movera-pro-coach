-- =============================================================================
-- Movera Pro Coach - I piani alimentari li scrive solo il nutrizionista.
-- Richiede: 20261216190000. Idempotente.
--
-- L'atleta continua a creare le proprie schede di allenamento; dei piani alimentari
-- può solo leggere quelli ricevuti e archiviare quello di un nutrizionista che non lo
-- segue più (archive_former_plan).
-- =============================================================================
do $$
declare
  _plan text := $p$owner = 'professional' and athlete_id in (select public.my_athlete_ids('nutrition'))$p$;
  _meal text := $p$athlete_id in (select public.my_athlete_ids('nutrition')) and exists (
                   select 1 from public.nutrition_plans p where p.id = plan_id and p.owner = 'professional')$p$;
  r record;
begin
  for r in select * from (values ('nutrition_plans', _plan), ('nutrition_meals', _meal)) as v(t, rule) loop
    execute format('drop policy if exists %I on public.%I', r.t || '_insert', r.t);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)',
      r.t || '_insert', r.t, r.rule);
    execute format('drop policy if exists %I on public.%I', r.t || '_update', r.t);
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)',
      r.t || '_update', r.t, r.rule, r.rule);
    execute format('drop policy if exists %I on public.%I', r.t || '_delete', r.t);
    execute format('create policy %I on public.%I for delete to authenticated using (%s)',
      r.t || '_delete', r.t, r.rule);
  end loop;
end $$;

-- Non serve più: l'atleta non può scrivere alcun piano alimentare.
drop trigger if exists trg_guard_athlete_plan on public.nutrition_plans;
drop function if exists public.tg_guard_athlete_nutrition_plan();

-- Eventuali piani già creati da atleti: non si cancellano, ma non restano attivi.
update public.nutrition_plans set status = 'archived' where owner = 'athlete' and status = 'active';
