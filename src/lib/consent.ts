import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/query";

/**
 * Versione dell'informativa in HealthNotice. Se il testo cambia nella sostanza va aggiornata
 * qui e in health_consent_version() con una nuova migrazione: il consenso sarà chiesto di nuovo.
 */
export const HEALTH_CONSENT_VERSION = "2026-12-17";

export const grantHealthConsent = async () =>
  unwrap(await supabase.rpc("grant_health_consent", { _version: HEALTH_CONSENT_VERSION }));

export const withdrawHealthConsent = async () => unwrap(await supabase.rpc("withdraw_health_consent"));

/** Atleti collegati di cui il professionista non può vedere i dati, perché manca il consenso. */
export const fetchAthletesWithoutConsent = async (): Promise<string[]> =>
  unwrap(await supabase.rpc("my_athletes_without_consent")) ?? [];
