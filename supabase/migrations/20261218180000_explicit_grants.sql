-- =============================================================================
-- Movera Pro Coach - Permessi espliciti sulle prime tabelle del progetto.
-- Idempotente, non tocca i dati.
--
-- Queste tabelle contavano sui permessi che Supabase dava in automatico a ogni tabella nuova.
-- I progetti recenti, come la produzione, non lo fanno più: lì nessun utente leggeva il proprio
-- ruolo e il proprio profilo. Le righe visibili restano decise dalle policy RLS.
-- =============================================================================
revoke all on public.profiles, public.user_roles, public.custom_exercises from public, anon, authenticated;
grant select, insert, update, delete on public.profiles, public.user_roles, public.custom_exercises to authenticated;
grant all on public.profiles, public.user_roles, public.custom_exercises to service_role;

-- Al contrario, questa aveva in automatico permessi di scrittura che nessuno usa.
revoke all on public.wearable_sync_logs from public, anon, authenticated;
grant select on public.wearable_sync_logs to authenticated;
