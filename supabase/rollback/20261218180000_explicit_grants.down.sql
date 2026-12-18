-- Annulla 20261218180000_explicit_grants.sql: torna ai permessi automatici di Supabase.
-- Non eseguirlo in produzione: lì gli utenti non leggerebbero più ruolo e profilo.
grant all on public.profiles, public.user_roles, public.custom_exercises to anon, authenticated, service_role;
grant all on public.wearable_sync_logs to authenticated;
