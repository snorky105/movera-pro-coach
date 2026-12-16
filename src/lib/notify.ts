import { supabase } from "@/integrations/supabase/client";

/**
 * Fa partire le email che il database ha appena messo in coda. Non blocca e non
 * segnala errori all'utente: l'operazione è già riuscita e l'email resta in coda.
 */
export function flushEmails() {
  supabase.functions
    .invoke("send-emails")
    .then(({ error }) => error && console.warn("Email in coda, invio non riuscito:", error.message))
    .catch((e) => console.warn("Email in coda, invio non riuscito:", e));
}
