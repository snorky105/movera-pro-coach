// Svuota la coda `email_outbox` spedendo con Resend. Istruzioni in README.md.
// Chi chiama non sceglie nulla: può solo far partire le email già in coda.
import { deliver } from "./deliver.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, body: unknown) => Response.json(body, { status, headers: cors });

function serviceKey(): string | undefined {
  const keys = Deno.env.get("SUPABASE_SECRET_KEYS");
  return (keys && JSON.parse(keys).default) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply(405, { error: "method not allowed" });

  const config = {
    supabaseUrl: Deno.env.get("SUPABASE_URL"),
    serviceKey: serviceKey(),
    resendKey: Deno.env.get("RESEND_API_KEY"),
    from: Deno.env.get("EMAIL_FROM"),
    appUrl: Deno.env.get("APP_URL"),
    contactTo: Deno.env.get("CONTACT_TO") ?? "hello@fitnessbymovera.com",
  };
  const missing = Object.entries(config).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) {
    console.error("configurazione mancante:", missing.join(", "));
    return reply(500, { error: "email not configured" });
  }

  try {
    return reply(200, await deliver(config as Parameters<typeof deliver>[0]));
  } catch (e) {
    console.error(e);
    return reply(500, { error: "delivery failed" });
  }
});
