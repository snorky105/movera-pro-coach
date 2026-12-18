import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/query";

/** Indirizzi dello stesso feed: https per copiarlo, webcal apre l'app di calendario, Google ha il suo. */
export function feedLinks(token: string, supabaseUrl: string = import.meta.env.VITE_SUPABASE_URL) {
  const https = `${supabaseUrl.replace(/\/$/, "")}/functions/v1/calendar-feed/${token}.ics`;
  const webcal = https.replace(/^https?:/, "webcal:");
  return { https, webcal, google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}` };
}

/** Il codice nasce alla prima richiesta. Con `rotate` il vecchio link smette subito di funzionare. */
export async function fetchFeedToken(rotate = false): Promise<string> {
  return unwrap(await supabase.rpc("calendar_token", { _rotate: rotate }));
}
