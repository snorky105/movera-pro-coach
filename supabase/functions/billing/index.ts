// Abbonamento dell'utente che chiama: { action: "checkout" | "change" | "portal" | "cancel", plan?, seats?, interval? }.
// Configurazione in README.md.
import { billing, readConfig, UserError } from "../_shared/stripe.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, body: unknown) => Response.json(body, { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply(405, { error: "Metodo non ammesso." });
  try {
    const config = readConfig((name) => Deno.env.get(name));

    // Chi è l'utente lo dice Auth, mai il contenuto della richiesta.
    const auth = await fetch(`${config.supabaseUrl}/auth/v1/user`, {
      headers: { apikey: config.serviceKey, Authorization: req.headers.get("Authorization") ?? "" },
    });
    if (!auth.ok) return reply(401, { error: "Accedi di nuovo e riprova." });
    const user = (await auth.json()) as { id: string; email: string };

    const { action, plan, seats, interval } = (await req.json().catch(() => ({}))) as { action?: string; plan?: unknown; seats?: unknown; interval?: unknown };
    const service = billing(config);
    switch (action) {
      case "checkout": return reply(200, { url: await service.checkout(user.id, user.email, plan, seats, interval) });
      case "portal": return reply(200, { url: await service.portal(user.id) });
      case "change": return reply(200, { ok: await service.change(user.id, plan, seats, interval).then(() => true) });
      case "cancel": return reply(200, { ok: await service.cancel(user.id).then(() => true) });
      default: return reply(400, { error: "Operazione non valida." });
    }
  } catch (e) {
    if (e instanceof UserError) return reply(400, { error: e.message });
    console.error(e);
    return reply(500, { error: "I pagamenti non sono disponibili in questo momento. Riprova più tardi." });
  }
});
