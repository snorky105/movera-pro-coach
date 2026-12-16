-- =============================================================================
-- Movera Pro Coach - Misure corporee inserite da coach e nutrizionista.
-- Richiede: 20261216120000. Idempotente.
--
-- Le policy dell'atleta (CRUD sulle proprie righe) restano invariate. Un
-- professionista con assegnamento ATTIVO può:
--   * inserire misure, sempre condivise: `shared` è il consenso dell'atleta e una
--     riga non condivisa sarebbe invisibile anche a chi l'ha scritta;
--   * modificare o eliminare solo quelle inserite da lui (created_by è impostato
--     da tg_audit e non è falsificabile), finché l'atleta le lascia condivise.
-- =============================================================================

drop policy if exists body_meas_insert_pro on public.body_measurements;
create policy body_meas_insert_pro on public.body_measurements for insert to authenticated
  with check (shared and athlete_id in (select public.my_athlete_ids()));

drop policy if exists body_meas_update_pro on public.body_measurements;
create policy body_meas_update_pro on public.body_measurements for update to authenticated
  using (shared and created_by = (select auth.uid()) and athlete_id in (select public.my_athlete_ids()))
  with check (shared and created_by = (select auth.uid()) and athlete_id in (select public.my_athlete_ids()));

drop policy if exists body_meas_delete_pro on public.body_measurements;
create policy body_meas_delete_pro on public.body_measurements for delete to authenticated
  using (shared and created_by = (select auth.uid()) and athlete_id in (select public.my_athlete_ids()));
