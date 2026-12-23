// Avvisi di Stripe dai conti dei professionisti. Pubblica (verify_jwt = false): vale solo la firma.
import { payments } from "../_shared/payments.ts";
import { readConfig, verifySignature } from "../_shared/stripe.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  try {
    const secret = Deno.env.get("STRIPE_CONNECT_WEBHOOK_SECRET");
    if (!secret) throw new Error("configurazione mancante: STRIPE_CONNECT_WEBHOOK_SECRET");
    const payload = await req.text();
    if (!(await verifySignature(payload, req.headers.get("Stripe-Signature"), secret)))
      return new Response("invalid signature", { status: 400 });
    await payments(readConfig((name) => Deno.env.get(name))).event(JSON.parse(payload));
    return new Response("ok");
  } catch (e) {
    console.error(e);
    return new Response("error", { status: 500 }); // Stripe riprova da sola per giorni
  }
});
