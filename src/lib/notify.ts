import { supabase } from "@/integrations/supabase/client";
import { reportError } from "@/lib/reportError";

/**
 * Fa partire le email che il database ha appena messo in coda. Non blocca e non
 * mostra errori all'utente (li trova l'admin nel log): l'operazione è già riuscita e l'email resta in coda.
 */
export function flushEmails() {
  const failed = (e: unknown) => {
    console.warn("Email in coda, invio non riuscito:", e);
    reportError("email", e);
  };
  supabase.functions
    .invoke("send-emails")
    .then(({ error }) => error && failed(error))
    .catch(failed);
}
