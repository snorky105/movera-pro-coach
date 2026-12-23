// @vitest-environment node
import { describe, expect, it } from "vitest";
import { daysLeft, PLANS, STUDIO, studioEuro } from "@/lib/billing";
import { billing, eventSdi, eventSubscription, form, readConfig, UserError, verifySignature } from "../../supabase/functions/_shared/stripe.ts";

const DAY = 864e5;
const config = { supabaseUrl: "https://db", serviceKey: "sb_secret_x", stripeKey: "sk_test_x", appUrl: "https://staging.it" };
const plans = PLANS.map((p) => ({ id: p.id, name: p.name, amount_cents: p.euro * 100, max_athletes: p.maxAthletes, seats: p.seats,
  ...(p.id === "studio"
    ? { extra_cents: STUDIO.extra * 100, discount_after: STUDIO.discountAfter, discount_cents: STUDIO.discounted * 100, max_seats: STUDIO.max }
    : { extra_cents: null, discount_after: null, discount_cents: null, max_seats: 1 }),
}));

type Options = { account?: Record<string, unknown> | null; athletes?: number; members?: number; subs?: Record<string, unknown>[]; sessions?: { id: string }[]; declined?: boolean };
const sub = (over: Record<string, unknown> = {}) => ({
  id: "sub_1", customer: "cus_1", status: "active", cancel_at_period_end: false, metadata: { user_id: "u1" },
  items: { data: [{ id: "si_1", current_period_end: 1800000000, price: { lookup_key: "movera_pro_5900" } }] }, ...over,
});

/** Stripe e database finti: registrano le chiamate. */
function setup(o: Options = {}) {
  const account = o.account === null ? null : {
    user_id: "u1", trial_ends_at: new Date(Date.now() - DAY).toISOString(), stripe_customer_id: "cus_1",
    stripe_subscription_id: null, plan: null, status: null, ...o.account,
  };
  const calls: { method: string; path: string; body: URLSearchParams }[] = [];
  const saved: Record<string, unknown>[] = [];
  const service = billing(config, async (url, init) => {
    if (url.startsWith("https://db")) {
      if (url.includes("billing_plans")) return Response.json(plans);
      if (url.includes("billing_athlete_count")) return Response.json(o.athletes ?? 0);
      if (url.includes("studio_members")) return Response.json(Array(o.members ?? 0).fill({ id: "m" }));
      if (init.method === "PATCH") saved.push(JSON.parse(String(init.body)));
      return Response.json(account ? [account] : []);
    }
    const path = url.replace("https://api.stripe.com/v1/", "").split("?")[0];
    const method = init.method!;
    calls.push({ method, path, body: new URLSearchParams(String(init.body ?? "")) });
    if (o.declined && method === "POST" && path.startsWith("subscriptions/")) return Response.json({ error: { code: "card_declined" } }, { status: 402 });
    if (path === "subscriptions") return Response.json({ data: o.subs ?? [] });
    if (path.startsWith("subscriptions/")) return Response.json(method === "DELETE" ? sub({ status: "canceled" }) : o.subs?.[0] ?? sub());
    if (path === "checkout/sessions" && method === "GET") return Response.json({ data: o.sessions ?? [] });
    if (path === "checkout/sessions") return Response.json({ url: "https://checkout.stripe.com/x" });
    if (path === "billing_portal/sessions") return Response.json({ url: "https://billing.stripe.com/x" });
    if (method === "GET") return Response.json({ data: [] });
    return Response.json({ id: `new_${path}` });
  });
  const post = (path: string) => calls.find((c) => c.method === "POST" && c.path === path)?.body;
  return { service, calls, saved, post };
}

describe("pagamento", () => {
  it("prezzo, IVA e utente sono decisi dal server", async () => {
    const { service, post } = setup();
    expect(await service.checkout("u1", "a@x.it", "starter")).toBe("https://checkout.stripe.com/x");
    expect(Object.fromEntries(post("prices")!)).toMatchObject({ unit_amount: "1900", currency: "eur", "recurring[interval]": "month", tax_behavior: "exclusive" });
    expect(Object.fromEntries(post("tax_rates")!)).toMatchObject({ percentage: "22", inclusive: "false" });
    const session = Object.fromEntries(post("checkout/sessions")!);
    expect(session).toMatchObject({
      mode: "subscription", "managed_payments[enabled]": "false", customer: "cus_1", "line_items[0][price]": "new_prices", "line_items[0][tax_rates][0]": "new_tax_rates",
      "subscription_data[metadata][user_id]": "u1", success_url: "https://staging.it/app/abbonamento?esito=ok",
    });
    expect(session).not.toHaveProperty("subscription_data[trial_end]");
  });
  it("chi si abbona durante la prova paga solo alla fine", async () => {
    const end = Date.now() + 10 * DAY;
    const { service, post } = setup({ account: { trial_ends_at: new Date(end).toISOString() } });
    await service.checkout("u1", "a@x.it", "pro");
    expect(post("checkout/sessions")!.get("subscription_data[trial_end]")).toBe(String(Math.floor(end / 1000)));
  });
  it("il cliente Stripe si crea una volta sola", async () => {
    const { service, post, saved } = setup({ account: { stripe_customer_id: null } });
    await service.checkout("u1", "a@x.it", "pro");
    expect(post("customers")!.get("metadata[user_id]")).toBe("u1");
    expect(saved[0]).toMatchObject({ stripe_customer_id: "new_customers" });
  });
  it("mai due abbonamenti: rifiuta se c'è già e chiude le pagine rimaste aperte", async () => {
    const open = setup({ subs: [sub()] });
    await expect(open.service.checkout("u1", "a@x.it", "pro")).rejects.toThrow(/già un abbonamento/);
    expect(open.saved[0]).toMatchObject({ plan: "pro", status: "active" });
    const { service, calls } = setup({ sessions: [{ id: "cs_old" }] });
    await service.checkout("u1", "a@x.it", "pro");
    expect(calls.some((c) => c.path === "checkout/sessions/cs_old/expire")).toBe(true);
  });
  it("rifiuta piani inventati, troppo piccoli o chiesti da un atleta", async () => {
    await expect(setup().service.checkout("u1", "a@x.it", "gratis")).rejects.toThrow(UserError);
    await expect(setup({ athletes: 16 }).service.checkout("u1", "a@x.it", "starter")).rejects.toThrow(/16 atleti/);
    await expect(setup({ athletes: 16 }).service.checkout("u1", "a@x.it", "pro")).resolves.toBeTruthy();
    await expect(setup({ account: null }).service.checkout("u1", "a@x.it", "pro")).rejects.toThrow(/solo per coach/);
  });
});

describe("pagamento annuale", () => {
  it("costa dieci mesi, con un prezzo Stripe tutto suo", async () => {
    const { service, post } = setup();
    await service.checkout("u1", "a@x.it", "plus", undefined, "year");
    expect(Object.fromEntries(post("prices")!)).toMatchObject({ unit_amount: "39000", "recurring[interval]": "year", lookup_key: "movera_plus_year_39000" });
  });
  it("Studio: anche i colleghi in più e lo sconto", async () => {
    const { service, post } = setup();
    await service.checkout("u1", "a@x.it", "studio", 12, "year");
    expect(Object.fromEntries(post("prices")!)).toMatchObject({
      "tiers[0][flat_amount]": "149000", "tiers[1][unit_amount]": "39000", "tiers[2][unit_amount]": "29000", lookup_key: "movera_studio_year_149000_39000_29000",
    });
  });
  it("salva ogni quanto si paga e rifiuta altri intervalli", async () => {
    const item = { id: "si_1", current_period_end: 1800000000, price: { lookup_key: "movera_plus_year_39000" } };
    const { service, saved } = setup({ subs: [sub({ items: { data: [item] } })] });
    await service.sync("sub_1");
    expect(saved[0]).toMatchObject({ plan: "plus", billing_interval: "year" });
    await expect(setup().service.checkout("u1", "a@x.it", "pro", undefined, "week")).rejects.toThrow(/ogni mese o ogni anno/);
  });
  it("Plus si ferma a 50 atleti", async () => {
    await expect(setup({ athletes: 50 }).service.checkout("u1", "a@x.it", "plus")).resolves.toBeTruthy();
    await expect(setup({ athletes: 51 }).service.checkout("u1", "a@x.it", "plus")).rejects.toThrow(/51 atleti/);
  });
});

describe("studio", () => {
  it("il prezzo cresce con i professionisti e cala dall'undicesimo", () => {
    expect([3, 4, 5, 10, 11, 20].map(studioEuro)).toEqual([149, 188, 227, 422, 451, 712]);
  });
  it("a Stripe arrivano gli stessi scaglioni e il numero scelto", async () => {
    const { service, post } = setup();
    await service.checkout("u1", "a@x.it", "studio", 12);
    const price = Object.fromEntries(post("prices")!);
    expect(price).toMatchObject({
      billing_scheme: "tiered", tiers_mode: "graduated", lookup_key: "movera_studio_14900_3900_2900",
      "tiers[0][up_to]": "3", "tiers[0][flat_amount]": "14900", "tiers[1][up_to]": "10", "tiers[1][unit_amount]": "3900",
      "tiers[2][up_to]": "inf", "tiers[2][unit_amount]": "2900",
    });
    expect(price).not.toHaveProperty("unit_amount");
    expect(post("checkout/sessions")!.get("line_items[0][quantity]")).toBe("12");
  });
  it.each([2, 21, 3.5, "5", -1])("rifiuta %s professionisti", async (n) => {
    await expect(setup().service.checkout("u1", "a@x.it", "studio", n)).rejects.toThrow(/da 3 a 20/);
  });
  it("non si scende sotto i colleghi già inseriti, e sugli altri piani il numero non conta", async () => {
    await expect(setup({ members: 4 }).service.checkout("u1", "a@x.it", "studio", 4)).rejects.toThrow(/siete in 5/);
    await expect(setup({ members: 4 }).service.checkout("u1", "a@x.it", "studio", 5)).resolves.toBeTruthy();
    const { service, post } = setup();
    await service.checkout("u1", "a@x.it", "pro", 9);
    expect(post("checkout/sessions")!.get("line_items[0][quantity]")).toBe("1");
  });
  it("salva il numero comprato", async () => {
    const item = { id: "si_1", quantity: 7, current_period_end: 1800000000, price: { lookup_key: "movera_studio_14900_3900_2900" } };
    const { service, saved } = setup({ subs: [sub({ items: { data: [item] } })] });
    await service.sync("sub_1");
    expect(saved[0]).toMatchObject({ plan: "studio", seats: 7 });
  });
});

describe("gestione", () => {
  const account = { stripe_subscription_id: "sub_1", plan: "pro", status: "active" };
  it("cambia piano sullo stesso abbonamento, pagando la differenza", async () => {
    const { service, post } = setup({ account });
    await service.change("u1", "studio", 6);
    expect(Object.fromEntries(post("subscriptions/sub_1")!)).toMatchObject({
      "items[0][id]": "si_1", "items[0][price]": "new_prices", "items[0][quantity]": "6", proration_behavior: "always_invoice", payment_behavior: "error_if_incomplete",
    });
  });
  it("carta rifiutata o pagamento in sospeso: messaggio chiaro, nessun cambio", async () => {
    const declined = setup({ account, declined: true });
    await expect(declined.service.change("u1", "studio")).rejects.toThrow(/Pagamento rifiutato/);
    expect(declined.saved).toEqual([]);
    await expect(setup({ account, subs: [sub({ status: "past_due" })] }).service.change("u1", "studio")).rejects.toThrow(/in sospeso/);
  });
  it("apre la pagina di Stripe e chiude l'abbonamento prima di eliminare l'account", async () => {
    expect(await setup({ account }).service.portal("u1")).toBe("https://billing.stripe.com/x");
    const { service, calls, saved } = setup({ account });
    await service.cancel("u1");
    expect(calls.at(-1)).toMatchObject({ method: "DELETE", path: "subscriptions/sub_1" });
    expect(saved[0]).toMatchObject({ status: "canceled" });
  });
});

describe("avvisi di Stripe", () => {
  it("salva lo stato riletto da Stripe", async () => {
    const { service, saved } = setup();
    await service.sync("sub_1");
    expect(saved[0]).toMatchObject({
      stripe_subscription_id: "sub_1", plan: "pro", status: "active", current_period_end: new Date(18e11).toISOString(), cancel_at_period_end: false,
    });
  });
  it.each([
    ["di un altro cliente", {}, { customer: "cus_altro" }],
    ["senza utente", {}, { metadata: {} }],
    ["vecchio e chiuso", { stripe_subscription_id: "sub_2" }, { status: "canceled" }],
  ])("ignora un abbonamento %s", async (_n, account, over) => {
    const { service, saved } = setup({ account, subs: [sub(over)] });
    await service.sync("sub_1");
    expect(saved).toEqual([]);
  });
  it("accetta solo firme valide e recenti", async () => {
    const now = 1.8e12, t = now / 1000, body = '{"a":1}';
    const sign = async (time: number, secret = "whsec") => {
      const bytes = (s: string) => new TextEncoder().encode(s);
      const key = await crypto.subtle.importKey("raw", bytes(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, bytes(`${time}.${body}`)));
      return `t=${time},v1=${[...mac].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
    };
    const good = await sign(t);
    expect(await verifySignature(body, good, "whsec", now)).toBe(true);
    expect(await verifySignature(body, `t=${t},v1=${"0".repeat(64)},${good.split(",")[1]}`, "whsec", now)).toBe(true);
    expect(await verifySignature(body + " ", good, "whsec", now)).toBe(false);
    expect(await verifySignature(body, await sign(t, "altro"), "whsec", now)).toBe(false);
    expect(await verifySignature(body, await sign(t - 301), "whsec", now)).toBe(false);
    expect(await verifySignature(body, null, "whsec", now)).toBe(false);
  });
  it("trova abbonamento e codice SDI nell'evento", () => {
    const object = { id: "cs", subscription: "sub_1", customer: "cus_1", custom_fields: [{ key: "sdi", text: { value: "ABC1234" } }] };
    expect(eventSubscription({ type: "checkout.session.completed", data: { object } })).toBe("sub_1");
    expect(eventSdi({ type: "checkout.session.completed", data: { object } })).toEqual({ customer: "cus_1", sdi: "ABC1234" });
    expect(eventSubscription({ type: "customer.subscription.deleted", data: { object: { id: "sub_9" } } })).toBe("sub_9");
    expect(eventSubscription({ type: "invoice.paid", data: { object: { id: "in" } } })).toBeNull();
  });
});

describe("configurazione e interfaccia", () => {
  it("lo staging rifiuta le chiavi vere", () => {
    const env = { SUPABASE_URL: "https://db", SUPABASE_SERVICE_ROLE_KEY: "k", APP_URL: "https://staging.it/" };
    const read = (extra: object) => () => readConfig((n) => ({ ...env, ...extra } as Record<string, string>)[n]);
    expect(read({ STRIPE_SECRET_KEY: "sk_live_x" })).toThrow(/chiavi Stripe di test/);
    expect(read({})).toThrow(/stripeKey/);
    expect(read({ STRIPE_SECRET_KEY: "sk_test_x" })()).toMatchObject({ appUrl: "https://staging.it" });
    expect(read({ STRIPE_SECRET_KEY: "sk_live_x", APP_URL: "https://movera.it" })()).toBeTruthy();
  });
  it("formato dei parametri e giorni rimasti", () => {
    expect(form({ a: { b: [1, { c: true }] }, d: null }).toString()).toBe("a%5Bb%5D%5B0%5D=1&a%5Bb%5D%5B1%5D%5Bc%5D=true");
    expect([daysLeft(null), daysLeft("2026-01-01", Date.parse("2026-02-01")), daysLeft("2026-01-03", Date.parse("2026-01-01T12:00Z"))]).toEqual([0, 0, 2]);
  });
  it("i piani mostrati coincidono con quelli del database", () => {
    const files = import.meta.glob<string>("/supabase/migrations/*_{billing,studio_seats,plans_and_yearly}.sql", { query: "?raw", import: "default", eager: true });
    const sql = Object.values(files).join("\n").replace(/\r/g, "");
    expect(sql).toContain(
      `amount_cents = ${PLANS.find((p) => p.id === "studio")!.euro * 100}, seats = ${STUDIO.included}, extra_cents = ${STUDIO.extra * 100},\n  discount_after = ${STUDIO.discountAfter}, discount_cents = ${STUDIO.discounted * 100}, max_seats = ${STUDIO.max} where id = 'studio'`,
    );
    for (const p of PLANS.filter((p) => p.id !== "studio")) expect(sql).toContain(`('${p.id}', '${p.name}', ${p.euro * 100}, ${p.maxAthletes}, ${p.seats})`);
  });
});
