// @vitest-environment node
import { describe, expect, it } from "vitest";
import { currentPurchase, priceText, purchaseState, type Purchase } from "@/lib/payments";
import { addPeriod, payments, subscriptionValues } from "../../supabase/functions/_shared/payments.ts";
import { UserError } from "../../supabase/functions/_shared/stripe.ts";

const DAY = 864e5;
const config = { supabaseUrl: "https://db", serviceKey: "sb_secret_x", stripeKey: "sk_test_x", appUrl: "https://staging.it" };
const PACK = "b0000000-0000-4000-8000-000000000001";
const ID = "e0000000-0000-4000-8000-000000000001";
const later = (days: number) => new Date(Date.now() + days * DAY).toISOString();
const pack = { id: PACK, professional_id: "pro", type: "coaching", title: "Mensile", description: null, amount_cents: 9000, period_unit: "month", period_count: 1, renews: true };
const bought = (over: object = {}) => ({
  ...pack, id: ID, athlete_id: "ath", status: "active", paid_at: later(-5), paid_until: later(25), cancel_at_period_end: false,
  stripe_account_id: "acct_1", stripe_session_id: "cs_1", stripe_subscription_id: "sub_1", stripe_customer_id: "cus_1", ...over,
});
const seconds = (days: number) => Math.floor(Date.now() / 1000) + days * 86400;
const sub = (over: object = {}) => ({
  id: "sub_1", status: "active", customer: "cus_1", cancel_at_period_end: false,
  items: { data: [{ current_period_start: seconds(-5), current_period_end: seconds(25) }] }, ...over,
});

type Options = { linked?: boolean; pack?: object; account?: object | null; enabled?: boolean; purchases?: Record<string, unknown>[]; covering?: object[]; session?: object; sub?: object; roles?: object[] };
function setup(o: Options = {}) {
  const calls: { method: string; path: string; url: string; body: Record<string, unknown>; account?: string; version?: string }[] = [];
  const written: { method: string; path: string; body: Record<string, unknown> }[] = [];
  const account = o.account === null ? [] : [{ user_id: "pro", stripe_account_id: "acct_1", charges_enabled: true, details_submitted: true, updated_at: later(-1), ...o.account }];
  const service = payments(config, async (url, init) => {
    const method = init.method!;
    if (url.startsWith("https://db")) {
      const path = url.replace("https://db/rest/v1/", "");
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      if (method !== "GET") written.push({ method, path, body });
      if (path.startsWith("payment_accounts")) return Response.json(method === "POST" ? [{ user_id: "pro", stripe_account_id: null, updated_at: later(0) }] : account);
      if (path.startsWith("athlete_packages")) return Response.json([{ ...pack, ...o.pack }]);
      if (path.startsWith("athlete_assignments")) return Response.json(o.linked === false ? [] : [{ id: "a" }]);
      if (path.startsWith("user_roles")) return Response.json(o.roles ?? [{ id: "r" }]);
      if (path.startsWith("profiles")) return Response.json([{ full_name: "Carla" }]);
      if (method === "POST") return Response.json([{ ...body, id: ID }]);
      if (path.includes("order=paid_until.desc")) return Response.json(o.covering ?? []);
      const query = new URLSearchParams(path.split("?")[1]);
      const on = query.get("stripe_account_id")?.slice(3);
      return Response.json((o.purchases ?? []).filter((p) => !on || p.stripe_account_id === on));
    }
    const headers = init.headers as Record<string, string>;
    const path = url.replace(/^https:\/\/api\.stripe\.com\/v\d\//, "").split("?")[0];
    const json = headers["Content-Type"] === "application/json";
    calls.push({ method, path, url, account: headers["Stripe-Account"], version: headers["Stripe-Version"],
      body: json ? JSON.parse(String(init.body)) : Object.fromEntries(new URLSearchParams(String(init.body ?? ""))) });
    if (path === "core/accounts") return Response.json({ id: "acct_new" });
    if (path === "core/account_links") return Response.json({ url: "https://connect.stripe.com/x" });
    if (path.startsWith("accounts/")) return Response.json({ charges_enabled: o.enabled ?? true, details_submitted: true });
    if (path === "checkout/sessions") return Response.json({ id: "cs_new", url: "https://checkout.stripe.com/x" });
    if (path.startsWith("checkout/sessions/")) return Response.json({ id: "cs_1", status: "open", payment_status: "unpaid", customer: "cus_1", subscription: null, payment_intent: null, ...o.session });
    if (path.startsWith("subscriptions/")) return Response.json(sub({ ...o.sub, ...(method === "POST" ? { cancel_at_period_end: true } : {}), ...(method === "DELETE" ? { status: "canceled", ended_at: seconds(0) } : {}) }));
    if (path === "billing_portal/configurations" && method === "GET") return Response.json({ data: [] });
    return Response.json({ id: `new_${path}`, url: "https://billing.stripe.com/x" });
  });
  return { service, calls, written, find: (method: string, path: string) => calls.find((c) => c.method === method && c.path === path) };
}

describe("conto del professionista", () => {
  it("si crea con i costi di Stripe a suo carico e si torna nella sua area", async () => {
    const t = setup({ account: null });
    expect(await t.service.connect("pro", "c@x.it", "coach")).toBe("https://connect.stripe.com/x");
    expect(t.find("POST", "core/accounts")!.body).toMatchObject({ dashboard: "full", defaults: { responsibilities: { fees_collector: "stripe", losses_collector: "stripe" } } });
    expect(t.written.at(-1)!.body).toMatchObject({ stripe_account_id: "acct_new" });
    expect(t.find("POST", "core/account_links")!.body).toMatchObject({ account: "acct_new", use_case: { account_onboarding: { return_url: "https://staging.it/app/coach/pagamenti?esito=conto" } } });
  });
  it("chi ce l'ha già non ne apre un altro; atleti e aree inventate sono rifiutati", async () => {
    const t = setup();
    await t.service.connect("pro", "c@x.it", "nutrizione");
    expect(t.find("POST", "core/accounts")).toBeUndefined();
    await expect(setup({ roles: [] }).service.connect("ath", "a@x.it", "coach")).rejects.toThrow(UserError);
    await expect(setup().service.connect("pro", "c@x.it", "//evil.it")).rejects.toThrow(UserError);
  });
});

describe("acquisto", () => {
  it("prezzo, durata e conto li decide il server, senza commissioni", async () => {
    const t = setup({ pack: { period_count: 3 } });
    expect(await t.service.buy("ath", "a@x.it", PACK)).toBe("https://checkout.stripe.com/x");
    const s = t.find("POST", "checkout/sessions")!;
    expect(s.account).toBe("acct_1");
    expect(s.body).toMatchObject({
      mode: "subscription", "line_items[0][price_data][unit_amount]": "9000", "line_items[0][price_data][recurring][interval]": "month",
      "line_items[0][price_data][recurring][interval_count]": "3", "subscription_data[metadata][purchase_id]": ID, success_url: `https://staging.it/app/atleta/pagamenti?acquisto=${ID}`,
    });
    expect(JSON.stringify(s.body)).not.toContain("application_fee");
    expect(t.written.at(-1)!.body).toMatchObject({ stripe_session_id: "cs_new" });
  });
  it("il pagamento unico non crea rinnovi", async () => {
    const t = setup({ pack: { renews: false } });
    await t.service.buy("ath", "a@x.it", PACK);
    const { body } = t.find("POST", "checkout/sessions")!;
    expect(body).toMatchObject({ mode: "payment", "payment_intent_data[metadata][purchase_id]": ID });
    expect(Object.keys(body).some((k) => k.includes("recurring") || k.startsWith("subscription_data"))).toBe(false);
  });
  it.each<[string, Options]>([
    ["chi non è seguito", { linked: false }],
    ["professionista senza conto", { account: null }],
    ["conto non ancora attivo", { enabled: false }],
    ["rinnovo già in corso", { purchases: [bought()] }],
    ["rinnovo non pagato", { purchases: [bought({ status: "past_due" })] }],
    ["pacchetto ancora lungo", { purchases: [bought({ renews: false })] }],
    ["pagina precedente già pagata", { purchases: [bought({ status: "pending", paid_at: null, renews: false })], session: { status: "complete", payment_status: "paid" } }],
  ])("rifiutato: %s", async (_name, o) => {
    const t = setup(o);
    await expect(t.service.buy("ath", "a@x.it", PACK)).rejects.toThrow(UserError);
    expect(t.find("POST", "checkout/sessions")).toBeUndefined();
  });
  it("una pagina di pagamento rimasta aperta si chiude prima di aprirne un'altra", async () => {
    const t = setup({ purchases: [bought({ status: "pending", paid_at: null, paid_until: null })] });
    await t.service.buy("ath", "a@x.it", PACK);
    const order = t.calls.filter((c) => c.method === "POST").map((c) => c.path);
    expect(order).toEqual(["checkout/sessions/cs_1/expire", "checkout/sessions"]);
  });
});

describe("stato riletto da Stripe", () => {
  const once = bought({ renews: false, status: "pending", paid_at: null, paid_until: null, stripe_subscription_id: null });
  const event = (type: string, object: object = { metadata: { purchase_id: ID } }, account = "acct_1") => ({ type, account, data: { object } }) as never;
  it("pagamento unico: vale dal termine di quello precedente, e un avviso doppio non allunga", async () => {
    const t = setup({ purchases: [once], covering: [{ paid_until: "2027-01-31T10:00:00.000Z" }], session: { status: "complete", payment_status: "paid" } });
    await t.service.event(event("checkout.session.completed"));
    expect(t.written).toHaveLength(1);
    expect(t.written[0].path).toContain("paid_at=is.null");
    expect(t.written[0].body).toMatchObject({ status: "active", paid_until: "2027-02-28T10:00:00.000Z" });
    const again = setup({ purchases: [{ ...once, paid_at: later(0) }], session: { payment_status: "paid" } });
    await again.service.event(event("checkout.session.completed"));
    expect(again.written).toHaveLength(0);
  });
  it("non pagato non attiva; rimborsato chiude", async () => {
    const t = setup({ purchases: [once], session: { status: "complete", payment_status: "unpaid" } });
    await t.service.event(event("checkout.session.completed"));
    expect(t.written).toHaveLength(0);
    const r = setup({ purchases: [{ ...once, status: "active", paid_at: later(-1) }], session: { payment_status: "paid", payment_intent: { latest_charge: { refunded: true } } } });
    await r.service.event(event("charge.refunded"));
    expect(r.written[0].body).toMatchObject({ status: "refunded" });
  });
  it("un altro conto non può toccare l'acquisto, e le vendite fuori da Movera si ignorano", async () => {
    const t = setup({ purchases: [bought()] });
    await t.service.event(event("customer.subscription.updated", undefined, "acct_altro"));
    await t.service.event(event("customer.subscription.updated", { metadata: {} }));
    await t.service.event(event("customer.subscription.updated", { metadata: { purchase_id: "x&status=eq.active" } }));
    expect(t.calls).toHaveLength(0);
    expect(t.written).toHaveLength(0);
  });
  it("rinnovo non riuscito: la copertura finisce dove iniziava il periodo non pagato", () => {
    const s = sub({ status: "past_due" });
    const start = new Date(s.items.data[0].current_period_start * 1000).toISOString();
    expect(subscriptionValues(s, { paid_at: later(-40), paid_until: later(25) })).toMatchObject({ status: "past_due", paid_until: start });
    expect(subscriptionValues(sub({ status: "canceled", ended_at: seconds(0) }), { paid_at: later(-40), paid_until: start })).toMatchObject({ status: "ended", paid_until: start });
    expect(subscriptionValues(sub({ status: "incomplete" }), { paid_at: null, paid_until: null })).not.toHaveProperty("paid_at");
  });
  it("conto scollegato: non si vende più", async () => {
    const t = setup();
    await t.service.event(event("account.application.deauthorized"));
    expect(t.written[0].body).toMatchObject({ stripe_account_id: null, charges_enabled: false });
  });
  it("durate", () => {
    const at = (d: string, unit: "month" | "week", n: number) => addPeriod(new Date(`${d}T10:00:00Z`), unit, n).toISOString().slice(0, 10);
    expect([at("2027-01-31", "month", 1), at("2026-12-23", "month", 12), at("2026-12-23", "week", 10)]).toEqual(["2027-02-28", "2027-12-23", "2027-03-03"]);
  });
});

describe("disdetta e carta", () => {
  it("disdicono tutti e due, gli estranei no", async () => {
    for (const who of ["ath", "pro"]) {
      const t = setup({ purchases: [bought()] });
      await t.service.cancel(who, ID);
      expect(t.find("POST", "subscriptions/sub_1")).toMatchObject({ account: "acct_1", body: { cancel_at_period_end: "true" } });
      expect(t.written.at(-1)!.body).toMatchObject({ cancel_at_period_end: true, status: "active" });
    }
    await expect(setup({ purchases: [bought()] }).service.cancel("altro", ID)).rejects.toThrow(UserError);
  });
  it("con un pagamento in sospeso si chiude subito, senza altri tentativi", async () => {
    const t = setup({ purchases: [bought({ status: "past_due" })], sub: { status: "past_due" } });
    await t.service.cancel("ath", ID);
    expect(t.find("DELETE", "subscriptions/sub_1")).toBeDefined();
  });
  it("la carta la cambia solo l'atleta, sul conto del professionista", async () => {
    const t = setup({ purchases: [bought()] });
    await t.service.portal("ath", ID);
    expect(t.find("POST", "billing_portal/sessions")).toMatchObject({ account: "acct_1", body: { customer: "cus_1" } });
    await expect(setup({ purchases: [bought()] }).service.portal("pro", ID)).rejects.toThrow(UserError);
  });
});

describe("testi", () => {
  const p = (over: object = {}) => bought(over) as unknown as Purchase;
  it("prezzo e durata", () => {
    const text = (o: object) => priceText({ ...pack, ...o }).replace(/\u00a0/g, " ");
    expect([text({}), text({ period_count: 3 }), text({ renews: false }), text({ renews: false, period_unit: "week", period_count: 10, amount_cents: 14990 })])
      .toEqual(["90 € ogni mese", "90 € ogni 3 mesi", "90 € per 1 mese", "149,90 € per 10 settimane"]);
  });
  it("situazione dell'atleta", () => {
    const label = (o: object) => purchaseState(p(o)).label;
    expect([label({}), label({ status: "past_due" }), label({ renews: false, paid_until: later(3) }), label({ paid_until: later(-1) }), label({ status: "refunded" })])
      .toEqual(["In regola", "Non pagato", "In scadenza", "Scaduto", "Rimborsato"]);
    expect(currentPurchase([p({ id: "x", renews: false, paid_until: later(90) }), p({ id: "y" })])?.id).toBe("y");
  });
});
