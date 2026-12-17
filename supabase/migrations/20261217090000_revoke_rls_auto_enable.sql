-- =============================================================================
-- Movera Pro Coach - Chiude al client la funzione rls_auto_enable().
-- La crea Supabase quando si attiva "RLS automatica" sul progetto: serve solo al
-- suo event trigger, che continua a funzionare. Dove non esiste non fa nulla. Idempotente.
-- =============================================================================
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
