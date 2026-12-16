-- =============================================================================
-- Movera Pro Coach - Valore 'pending' per gli inviti atleta <-> professionista.
-- Sta in una migrazione a sé: Postgres non permette di USARE un nuovo valore di
-- enum nella stessa transazione che lo aggiunge (lo usa la 20261216140000).
-- Idempotente.
-- =============================================================================
alter type public.assignment_status add value if not exists 'pending' before 'active';
