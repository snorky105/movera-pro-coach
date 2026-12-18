// Calendario personale in formato ICS, da aggiungere a Apple Calendar, Google Calendar o altri.
// Le app di calendario non hanno una sessione Movera: chi legge lo decide il codice nel link.
import { handle } from "./handler.ts";

function serviceKey(): string | undefined {
  const keys = Deno.env.get("SUPABASE_SECRET_KEYS");
  return (keys && JSON.parse(keys).default) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
}

Deno.serve(async (req) => {
  try {
    return await handle(req, { supabaseUrl: Deno.env.get("SUPABASE_URL")!, serviceKey: serviceKey()! });
  } catch (e) {
    console.error(e);
    return new Response("Calendario non disponibile", { status: 500 });
  }
});
