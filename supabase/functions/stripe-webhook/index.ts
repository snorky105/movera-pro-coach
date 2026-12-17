// Riceve gli avvisi di Stripe. Pubblica (verify_jwt = false): vale solo la firma.
import { billing, eventSdi, eventSubscription, readConfig, verifySignature } from "../_shared/stripe.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  try {
    const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
    if (!secret) throw new Error("configurazione mancante: STRIPE_WEBHOOK_SECRET");
    const payload = await req.text();
    if (!(await verifySignature(payload, req.headers.get("Stripe-Signature"), secret)))
      return new Response("invalid signature", { status: 400 });

    const event = JSON.parse(payload);
    const subscription = eventSubscription(event);
    if (subscription) {
      const service = billing(readConfig((name) => Deno.env.get(name)));
      await service.sync(subscription);
      const fiscal = eventSdi(event);
      if (fiscal) await service.saveSdi(fiscal.customer, fiscal.sdi);
    }
    return new Response("ok");
  } catch (e) {
    console.error(e);
    return new Response("error", { status: 500 }); // Stripe riprova da sola per giorni
  }
});
