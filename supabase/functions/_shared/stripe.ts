// Abbonamenti con Stripe, senza librerie. Usato da `billing` e `stripe-webhook`.
// Lo stato si rilegge sempre da Stripe: gli eventi possono arrivare doppi o in disordine.

export type Http = (url: string, init: RequestInit) => Promise<Response>;
export type Config = {
  supabaseUrl: string;
  /** Chiave segreta (sb_secret_...) o service_role storica. */
  serviceKey: string;
  stripeKey: string;
  appUrl: string;
};
export type Plan = {
  id: string;
  name: string;
  amount_cents: number;
  max_athletes: number | null;
  /** Professionisti compresi nel prezzo. */
  seats: number;
  /** Prezzo di ogni professionista in più; null = numero fisso. */
  extra_cents: number | null;
  discount_after: number | null;
  discount_cents: number | null;
  max_seats: number;
};
type Account = {
  user_id: string;
  trial_ends_at: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  plan: string | null;
  status: string | null;
};
type Subscription = {
  id: string;
  customer: string;
  status: string;
  cancel_at_period_end: boolean;
  cancel_at?: number | null;
  current_period_end?: number;
  metadata: Record<string, string>;
  items: { data: { id: string; quantity?: number; current_period_end?: number; price: { lookup_key: string | null } }[] };
};

/** Ogni quanto si paga. Un anno costa quanto dieci mesi. */
export type Interval = "month" | "year";
const YEAR_MONTHS = 10;

/** Errore con un testo da mostrare all'utente. */
export class UserError extends Error {}

const STRIPE_VERSION = "2025-03-31.basil";
const LIVE = ["active", "trialing", "past_due", "unpaid", "paused", "incomplete"];
const MIN_TRIAL_MS = 49 * 3600_000; // Stripe chiede almeno 48 ore

/** {a: {b: [1]}} -> a[b][0]=1 */
export function form(data: unknown, prefix = "", out = new URLSearchParams()): URLSearchParams {
  if (data === undefined || data === null) return out;
  if (typeof data !== "object") out.append(prefix, String(data));
  else for (const [k, v] of Object.entries(data)) form(v, prefix ? `${prefix}[${k}]` : k, out);
  return out;
}

export function readConfig(env: (name: string) => string | undefined): Config {
  const keys = env("SUPABASE_SECRET_KEYS");
  const config = {
    supabaseUrl: env("SUPABASE_URL"),
    serviceKey: (keys && JSON.parse(keys).default) || env("SUPABASE_SERVICE_ROLE_KEY"),
    stripeKey: env("STRIPE_SECRET_KEY"),
    appUrl: env("APP_URL")?.replace(/\/+$/, ""),
  };
  const missing = Object.entries(config).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) throw new Error(`configurazione mancante: ${missing.join(", ")}`);
  if (config.appUrl!.includes("staging") && !/^[sr]k_test_/.test(config.stripeKey!))
    throw new Error("sullo staging si usano solo chiavi Stripe di test");
  return config as Config;
}

/** Chiamate al database e a Stripe. Con `connected` si lavora sul conto di un professionista. */
export function clients(config: Config, http: Http = fetch) {
  const db = async (path: string, init: { method?: string; body?: unknown } = {}) => {
    const res = await http(`${config.supabaseUrl}/rest/v1/${path}`, {
      method: init.method ?? "GET",
      headers: {
        apikey: config.serviceKey,
        "Content-Type": "application/json",
        Prefer: "return=representation",
        // Le chiavi nuove non sono JWT e vanno solo in `apikey`.
        ...(config.serviceKey.startsWith("sb_") ? {} : { Authorization: `Bearer ${config.serviceKey}` }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    if (!res.ok) throw new Error(`database ${path.split("?")[0]}: HTTP ${res.status} ${await res.text()}`);
    return res.json();
  };

  const stripe = async (method: string, path: string, data?: unknown, idempotencyKey?: string, connected?: string) => {
    const query = method === "GET" && data ? `?${form(data)}` : "";
    const res = await http(`https://api.stripe.com/v1/${path}${query}`, {
      method,
      headers: {
        Authorization: `Bearer ${config.stripeKey}`,
        "Stripe-Version": STRIPE_VERSION,
        "Content-Type": "application/x-www-form-urlencoded",
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
        ...(connected ? { "Stripe-Account": connected } : {}),
      },
      body: method === "POST" ? form(data ?? {}).toString() : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 402) throw new UserError("Pagamento rifiutato: aggiorna la carta da \"Pagamenti e fatture\" e riprova.");
      throw new Error(`Stripe ${method} ${path}: ${res.status} ${body.error?.code ?? ""} ${body.error?.message ?? ""}`);
    }
    return body;
  };
  return { db, stripe };
}

export function billing(config: Config, http: Http = fetch) {
  const { db, stripe } = clients(config, http);

  const account = async (userId: string): Promise<Account> => {
    const [row] = await db(`billing_accounts?user_id=eq.${encodeURIComponent(userId)}`);
    if (!row) throw new UserError("Gli abbonamenti sono solo per coach e nutrizionisti.");
    return row;
  };
  const update = (userId: string, values: Record<string, unknown>) =>
    db(`billing_accounts?user_id=eq.${encodeURIComponent(userId)}`, {
      method: "PATCH",
      body: { ...values, updated_at: new Date().toISOString() },
    });

  /** Il piano e la quantità da comprare, se esistono e se atleti e colleghi attuali ci stanno. */
  const plan = async (userId: string, id: unknown, seats: unknown): Promise<{ chosen: Plan; quantity: number }> => {
    const plans: Plan[] = await db("billing_plans?select=*");
    const found = plans.find((p) => p.id === id);
    if (!found) throw new UserError("Piano non valido.");
    if (found.max_athletes !== null) {
      const used: number = await db("rpc/billing_athlete_count", { method: "POST", body: { _user: userId } });
      if (used > found.max_athletes)
        throw new UserError(`Segui ${used} atleti, ma ${found.name} arriva a ${found.max_athletes}. Scegli un piano più grande.`);
    }
    if (found.extra_cents === null) return { chosen: found, quantity: 1 };
    const quantity = seats ?? found.seats;
    if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < found.seats || quantity > found.max_seats)
      throw new UserError(`Scegli da ${found.seats} a ${found.max_seats} professionisti.`);
    const members: unknown[] = await db(`studio_members?select=id&owner_id=eq.${encodeURIComponent(userId)}`);
    if (members.length + 1 > quantity)
      throw new UserError(`Nel tuo studio siete in ${members.length + 1}: rimuovi prima qualche collega o scegli un numero più alto.`);
    return { chosen: found, quantity };
  };

  /** Prezzo del piano: creato alla prima richiesta. L'importo è nella chiave, così se cambia se ne crea uno nuovo. */
  const price = async (base: Plan, interval: Interval): Promise<string> => {
    const yearly = interval === "year";
    const total = (cents: number | null) => (cents === null ? null : cents * (yearly ? YEAR_MONTHS : 1));
    const p = { ...base, amount_cents: total(base.amount_cents)!, extra_cents: total(base.extra_cents), discount_cents: total(base.discount_cents) };
    const tiered = p.extra_cents !== null;
    const key = ["movera", p.id, ...(yearly ? ["year"] : []), p.amount_cents, ...(tiered ? [p.extra_cents, p.discount_cents] : [])].join("_");
    const { data } = await stripe("GET", "prices", { lookup_keys: [key], active: true });
    if (data[0]) return data[0].id;
    const created = await stripe("POST", "prices", {
      currency: "eur",
      ...(tiered
        ? {
          billing_scheme: "tiered",
          tiers_mode: "graduated",
          tiers: [
            { up_to: p.seats, flat_amount: p.amount_cents, unit_amount: 0 },
            { up_to: p.discount_after, unit_amount: p.extra_cents },
            { up_to: "inf", unit_amount: p.discount_cents },
          ],
        }
        : { unit_amount: p.amount_cents }),
      recurring: { interval },
      tax_behavior: "exclusive",
      lookup_key: key,
      product_data: { name: `Movera ${p.name}` },
    }, `price-${key}`);
    return created.id;
  };

  const vat = async (): Promise<string> => {
    const { data } = await stripe("GET", "tax_rates", { active: true, limit: 100 });
    const found = data.find((r: { metadata?: Record<string, string> }) => r.metadata?.movera === "iva22");
    if (found) return found.id;
    const created = await stripe("POST", "tax_rates", {
      display_name: "IVA", percentage: 22, inclusive: false, country: "IT", metadata: { movera: "iva22" },
    }, "tax-iva22");
    return created.id;
  };

  const customer = async (acc: Account, email: string): Promise<string> => {
    if (acc.stripe_customer_id) return acc.stripe_customer_id;
    const created = await stripe("POST", "customers", {
      email, preferred_locales: ["it"], metadata: { user_id: acc.user_id },
    }, `customer-${acc.user_id}`);
    await update(acc.user_id, { stripe_customer_id: created.id });
    return created.id;
  };

  const save = async (sub: Subscription) => {
    const userId = sub.metadata.user_id;
    if (!userId) return; // abbonamento creato a mano in Stripe, non dall'app
    const [acc]: Account[] = await db(`billing_accounts?user_id=eq.${encodeURIComponent(userId)}`);
    if (!acc || acc.stripe_customer_id !== sub.customer) return; // account eliminato
    // La chiusura di un vecchio abbonamento non deve toccare quello nuovo.
    if (acc.stripe_subscription_id && acc.stripe_subscription_id !== sub.id && !LIVE.includes(sub.status)) return;
    const item = sub.items.data[0];
    const [, planId, yearly] = /^movera_([a-z]+)(_year)?(?:_\d+)+$/.exec(item?.price.lookup_key ?? "") ?? [];
    if (!planId) throw new Error(`abbonamento ${sub.id}: prezzo non riconosciuto`);
    const end = item.current_period_end ?? sub.current_period_end;
    await update(userId, {
      stripe_subscription_id: sub.id,
      plan: planId,
      seats: item.quantity ?? 1,
      billing_interval: yearly ? "year" : "month",
      status: sub.status,
      current_period_end: end ? new Date(end * 1000).toISOString() : null,
      cancel_at_period_end: sub.cancel_at_period_end || !!sub.cancel_at,
    });
  };
  const sync = async (subscriptionId: string) => save(await stripe("GET", `subscriptions/${encodeURIComponent(subscriptionId)}`));

  const current = async (acc: Account): Promise<Subscription> => {
    if (!acc.stripe_subscription_id) throw new UserError("Non hai un abbonamento attivo.");
    const sub: Subscription = await stripe("GET", `subscriptions/${acc.stripe_subscription_id}`);
    if (!LIVE.includes(sub.status)) throw new UserError("Non hai un abbonamento attivo.");
    return sub;
  };

  const portalConfiguration = async (): Promise<string> => {
    const { data } = await stripe("GET", "billing_portal/configurations", { active: true, limit: 100 });
    const found = data.find((c: { metadata?: Record<string, string> }) => c.metadata?.movera === "v1");
    if (found) return found.id;
    const created = await stripe("POST", "billing_portal/configurations", {
      business_profile: { privacy_policy_url: `${config.appUrl}/privacy`, terms_of_service_url: `${config.appUrl}/termini` },
      features: {
        invoice_history: { enabled: true },
        payment_method_update: { enabled: true },
        customer_update: { enabled: true, allowed_updates: ["email", "address", "tax_id"] },
        subscription_cancel: { enabled: true, mode: "at_period_end" },
      },
      metadata: { movera: "v1" },
    }, "portal-v1");
    return created.id;
  };

  const intervalOf = (every: unknown): Interval => {
    if (every === undefined || every === "month") return "month";
    if (every === "year") return "year";
    throw new UserError("Scegli se pagare ogni mese o ogni anno.");
  };

  const page = `${config.appUrl}/app/abbonamento`;
  return {
    sync,

    /** Copia il codice destinatario sul cliente Stripe, dove lo trova chi emette la fattura. */
    async saveSdi(customerId: string, sdi: string) {
      await stripe("POST", `customers/${encodeURIComponent(customerId)}`, { metadata: { sdi } });
    },

    /** Pagina di pagamento di Stripe. La prova residua resta gratuita. */
    async checkout(userId: string, email: string, planId: unknown, seats?: unknown, every?: unknown) {
      const interval = intervalOf(every);
      const acc = await account(userId);
      const { chosen, quantity } = await plan(userId, planId, seats);
      const customerId = await customer(acc, email);
      const { data: subs } = await stripe("GET", "subscriptions", { customer: customerId, status: "all", limit: 100 });
      const open = (subs as Subscription[]).find((s) => LIVE.includes(s.status) && s.status !== "incomplete");
      if (open) {
        await save(open);
        throw new UserError("Hai già un abbonamento: ricarica la pagina per gestirlo.");
      }
      // Una pagina di pagamento rimasta aperta in un'altra scheda creerebbe un secondo abbonamento.
      const { data: sessions } = await stripe("GET", "checkout/sessions", { customer: customerId, status: "open" });
      for (const s of sessions) await stripe("POST", `checkout/sessions/${s.id}/expire`);

      const trialEnd = Date.parse(acc.trial_ends_at);
      const session = await stripe("POST", "checkout/sessions", {
        mode: "subscription",
        // Attivo di base sui conti nuovi, ma non ammette la raccolta di partita IVA: qui vende Movera, non Stripe.
        managed_payments: { enabled: false },
        customer: customerId,
        locale: "it",
        line_items: [{ price: await price(chosen, interval), quantity, tax_rates: [await vat()] }],
        billing_address_collection: "required",
        tax_id_collection: { enabled: true },
        customer_update: { name: "auto", address: "auto" },
        custom_fields: [{
          key: "sdi", type: "text", optional: true,
          label: { type: "custom", custom: "Codice destinatario SDI o PEC" },
        }],
        subscription_data: {
          metadata: { user_id: userId },
          ...(trialEnd - Date.now() > MIN_TRIAL_MS ? { trial_end: Math.floor(trialEnd / 1000) } : {}),
        },
        success_url: `${page}?esito=ok`,
        cancel_url: page,
      });
      return session.url as string;
    },

    /** Cambio immediato di piano, professionisti o frequenza: si paga o si scala solo la differenza. */
    async change(userId: string, planId: unknown, seats?: unknown, every?: unknown) {
      const interval = intervalOf(every);
      const acc = await account(userId);
      const sub = await current(acc);
      if (sub.status !== "active" && sub.status !== "trialing")
        throw new UserError("C'è un pagamento in sospeso: aggiorna la carta da \"Pagamenti e fatture\", poi cambia piano.");
      const { chosen, quantity } = await plan(userId, planId, seats);
      await save(await stripe("POST", `subscriptions/${sub.id}`, {
        items: [{ id: sub.items.data[0].id, price: await price(chosen, interval), quantity, tax_rates: [await vat()] }],
        proration_behavior: "always_invoice",
        payment_behavior: "error_if_incomplete",
      }));
    },

    /** Pagina di Stripe per carta, fatture, dati fiscali e disdetta. */
    async portal(userId: string) {
      const acc = await account(userId);
      if (!acc.stripe_customer_id) throw new UserError("Non hai ancora pagamenti da gestire.");
      const session = await stripe("POST", "billing_portal/sessions", {
        customer: acc.stripe_customer_id, locale: "it", return_url: page, configuration: await portalConfiguration(),
      });
      return session.url as string;
    },

    /** Chiusura immediata, prima di eliminare l'account. */
    async cancel(userId: string) {
      const acc = await account(userId);
      if (!acc.stripe_subscription_id) return;
      const sub: Subscription = await stripe("GET", `subscriptions/${acc.stripe_subscription_id}`);
      await save(LIVE.includes(sub.status) ? await stripe("DELETE", `subscriptions/${sub.id}`) : sub);
    },
  };
}

/** Verifica la firma `Stripe-Signature` sul testo esatto ricevuto. */
export async function verifySignature(payload: string, header: string | null, secret: string, now = Date.now()) {
  const parts = (header ?? "").split(",").map((p) => p.trim().split("="));
  const time = parts.find(([k]) => k === "t")?.[1] ?? "";
  if (!/^\d+$/.test(time) || Math.abs(now / 1000 - Number(time)) > 300) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  for (const [k, v] of parts) {
    if (k !== "v1" || !/^[0-9a-f]{64}$/.test(v ?? "")) continue;
    const bytes = Uint8Array.from(v.match(/../g)!, (h) => parseInt(h, 16));
    if (await crypto.subtle.verify("HMAC", key, bytes, encoder.encode(`${time}.${payload}`))) return true;
  }
  return false;
}

type Field = { key: string; text?: { value?: string | null } };
/** Codice SDI o PEC scritti nella pagina di pagamento. */
export function eventSdi(event: { type?: string; data?: { object?: Record<string, unknown> } }) {
  if (event.type !== "checkout.session.completed") return null;
  const { customer, custom_fields } = event.data?.object ?? {};
  const sdi = ((custom_fields as Field[]) ?? []).find((f) => f.key === "sdi")?.text?.value;
  return customer && sdi ? { customer: customer as string, sdi } : null;
}

/** Abbonamento a cui si riferisce un evento, se c'è. */
export function eventSubscription(event: { type?: string; data?: { object?: Record<string, unknown> } }): string | null {
  const object = event.data?.object ?? {};
  if (event.type?.startsWith("customer.subscription.")) return (object.id as string) ?? null;
  if (event.type === "checkout.session.completed") return (object.subscription as string) ?? null;
  return null;
}
