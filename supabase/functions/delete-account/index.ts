// Un amministratore elimina un account: { user_id }. I permessi li controlla il database.
import { billing, readConfig, UserError } from "../_shared/stripe.ts";
import { payments } from "../_shared/payments.ts";
import { deleteAccount } from "./handler.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, body: unknown) => Response.json(body, { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply(405, { error: "Metodo non ammesso." });
  const authorization = req.headers.get("Authorization");
  const apikey = req.headers.get("apikey");
  if (!authorization || !apikey) return reply(401, { error: "Accedi di nuovo e riprova." });
  try {
    const env = (name: string) => Deno.env.get(name);
    const keys = env("SUPABASE_SECRET_KEYS");
    const serviceKey = (keys && JSON.parse(keys).default) || env("SUPABASE_SERVICE_ROLE_KEY");
    const { user_id } = (await req.json().catch(() => ({}))) as { user_id?: unknown };
    await deleteAccount(
      { supabaseUrl: env("SUPABASE_URL")!, serviceKey },
      { authorization, apikey },
      user_id,
      // La configurazione di Stripe serve solo se c'è un abbonamento da chiudere.
      async (id) => billing(readConfig(env)).cancel(id),
      async (id) => payments(readConfig(env)).stopAll(id),
    );
    return reply(200, { ok: true });
  } catch (e) {
    if (e instanceof UserError) return reply(400, { error: e.message });
    console.error(e);
    return reply(500, { error: "Eliminazione non completata. Riprova tra poco." });
  }
});
