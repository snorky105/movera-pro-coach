// Pagamenti dell'atleta al suo professionista, sul conto Stripe del professionista (Connect,
// addebiti diretti). Movera non trattiene commissioni. Usato da `payments` e `payments-webhook`.
// Come per gli abbonamenti, lo stato si rilegge sempre da Stripe.
import { clients, type Config, type Http, UserError } from "./stripe.ts";

type Row = {
  user_id: string;
  stripe_account_id: string | null;
  charges_enabled: boolean;
  details_submitted: boolean;
  updated_at: string;
};
type Unit = "month" | "week";
type Package = {
  id: string;
  professional_id: string;
  type: "coaching" | "nutrition";
  title: string;
  description: string | null;
  amount_cents: number;
  period_unit: Unit;
  period_count: number;
  renews: boolean;
};
type Purchase = Omit<Package, "description"> & {
  athlete_id: string | null;
  status: "pending" | "active" | "past_due" | "ended" | "refunded";
  paid_at: string | null;
  paid_until: string | null;
  cancel_at_period_end: boolean;
  stripe_account_id: string;
  stripe_session_id: string | null;
  stripe_subscription_id: string | null;
  stripe_customer_id: string | null;
};
type Sub = {
  id: string;
  status: string;
  customer: string;
  cancel_at_period_end: boolean;
  cancel_at?: number | null;
  ended_at?: number | null;
  items: { data: { current_period_start: number; current_period_end: number }[] };
};
type Session = {
  id: string;
  status: string;
  payment_status: string;
  customer: string | null;
  subscription: string | null;
  payment_intent: { latest_charge?: { refunded?: boolean } | null } | null;
};

// La versione 2 dei conti è quella richiesta alle integrazioni nuove, e vuole la sua versione.
const ACCOUNTS_VERSION = "2026-12-16.endive";
const DAY = 864e5;
/** Un nuovo pacchetto che si rinnova si compra solo quando il precedente sta per finire. */
const OVERLAP_DAYS = 7;
const AREAS = ["coach", "nutrizione"];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

/** Fine del periodo. Il 31 gennaio più un mese è l'ultimo di febbraio, non i primi di marzo. */
export function addPeriod(from: Date, unit: Unit, count: number): Date {
  if (unit === "week") return new Date(from.getTime() + count * 7 * DAY);
  const to = new Date(from);
  to.setUTCMonth(to.getUTCMonth() + count);
  if (to.getUTCDate() !== from.getUTCDate()) to.setUTCDate(0);
  return to;
}

/** Cosa scrivere di un rinnovo. Se l'ultimo periodo non è stato pagato, la copertura finisce dove iniziava. */
export function subscriptionValues(sub: Sub, before: Pick<Purchase, "paid_at" | "paid_until">, now = new Date()) {
  const { current_period_start: start, current_period_end: end } = sub.items.data[0];
  const base = {
    stripe_subscription_id: sub.id,
    stripe_customer_id: sub.customer,
    cancel_at_period_end: sub.cancel_at_period_end || !!sub.cancel_at,
  };
  if (sub.status === "active" || sub.status === "trialing")
    return { ...base, status: "active", paid_at: before.paid_at ?? now.toISOString(), paid_until: iso(end) };
  if (["past_due", "unpaid", "paused"].includes(sub.status))
    return { ...base, status: "past_due", paid_until: before.paid_at ? iso(start) : null };
  if (sub.status === "canceled") {
    const stop = iso(sub.ended_at ?? now.getTime() / 1000);
    return { ...base, status: "ended", paid_until: before.paid_until && before.paid_until < stop ? before.paid_until : before.paid_at && stop };
  }
  return { ...base, status: sub.status === "incomplete_expired" ? "ended" : "pending" };
}

export function payments(config: Config, http: Http = fetch) {
  const { db, stripe } = clients(config, http);
  const eq = (value: string) => `eq.${encodeURIComponent(value)}`;
  const patch = (path: string, body: Record<string, unknown>) =>
    db(path, { method: "PATCH", body: { ...body, updated_at: new Date().toISOString() } });

  /** I conti si creano con la versione 2 delle API, che parla JSON. */
  const stripeV2 = async (path: string, body: unknown, idempotencyKey?: string) => {
    const res = await http(`https://api.stripe.com/v2/core/${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.stripeKey}`,
        "Stripe-Version": ACCOUNTS_VERSION,
        "Content-Type": "application/json",
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    const answer = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Stripe v2 ${path}: ${res.status} ${answer.error?.code ?? ""} ${answer.error?.message ?? ""}`);
    return answer;
  };

  const accountOf = async (userId: string): Promise<Row | undefined> =>
    (await db(`payment_accounts?user_id=${eq(userId)}`))[0];

  const readAccount = async (row: Row) => {
    if (!row.stripe_account_id) return { charges_enabled: false, details_submitted: false };
    const { charges_enabled, details_submitted } = await stripe("GET", `accounts/${encodeURIComponent(row.stripe_account_id)}`);
    const values = { charges_enabled: !!charges_enabled, details_submitted: !!details_submitted };
    if (values.charges_enabled !== row.charges_enabled || values.details_submitted !== row.details_submitted)
      await patch(`payment_accounts?user_id=${eq(row.user_id)}`, values);
    return values;
  };

  const purchaseOf = async (userId: string, id: unknown): Promise<Purchase> => {
    if (typeof id !== "string" || !UUID.test(id)) throw new UserError("Pagamento non trovato.");
    const [row]: Purchase[] = await db(`athlete_purchases?id=${eq(id)}`);
    if (!row || (row.athlete_id !== userId && row.professional_id !== userId)) throw new UserError("Pagamento non trovato.");
    return row;
  };

  const save = (p: Purchase, values: Record<string, unknown>) => patch(`athlete_purchases?id=${eq(p.id)}`, values);

  /** Rilegge un acquisto da Stripe. Si può ripetere quante volte si vuole. */
  const sync = async (p: Purchase) => {
    if (!p.stripe_session_id) return;
    const on = p.stripe_account_id;
    let subscription = p.stripe_subscription_id;
    if (!subscription) {
      const session: Session = await stripe("GET", `checkout/sessions/${encodeURIComponent(p.stripe_session_id)}`, { expand: ["payment_intent.latest_charge"] }, undefined, on);
      if (!p.renews) {
        if (session.payment_intent?.latest_charge?.refunded) {
          if (p.status !== "refunded") await save(p, { status: "refunded", paid_until: new Date().toISOString() });
          return;
        }
        if (session.payment_status !== "paid" || p.paid_at) return;
        // Se il pacchetto precedente non è finito, questo comincia dopo.
        const others: Purchase[] = await db(`athlete_purchases?athlete_id=${eq(p.athlete_id ?? "")}&professional_id=${eq(p.professional_id)}&type=${eq(p.type)}&status=eq.active&paid_until=gt.${encodeURIComponent(new Date().toISOString())}&order=paid_until.desc&limit=1`);
        const from = others[0]?.paid_until ? new Date(others[0].paid_until) : new Date();
        // Due avvisi insieme non devono allungare due volte: scrive solo il primo.
        await patch(`athlete_purchases?id=${eq(p.id)}&paid_at=is.null`, {
          status: "active", paid_at: new Date().toISOString(), stripe_customer_id: session.customer,
          paid_until: addPeriod(from, p.period_unit, p.period_count).toISOString(),
        });
        return;
      }
      subscription = session.subscription;
      if (!subscription) return;
    }
    const sub: Sub = await stripe("GET", `subscriptions/${encodeURIComponent(subscription)}`, undefined, undefined, on);
    await save(p, subscriptionValues(sub, p));
  };

  /** Ferma il rinnovo: resta valido quello che è già pagato. Se c'è un pagamento in sospeso chiude subito. */
  const stop = async (p: Purchase) => {
    if (!p.stripe_subscription_id) throw new UserError("Questo pacchetto non si rinnova.");
    const path = `subscriptions/${encodeURIComponent(p.stripe_subscription_id)}`;
    const now: Sub = await stripe("GET", path, undefined, undefined, p.stripe_account_id);
    const sub: Sub = ["canceled", "incomplete_expired"].includes(now.status) ? now
      : now.status === "active" || now.status === "trialing"
        ? await stripe("POST", path, { cancel_at_period_end: true }, undefined, p.stripe_account_id)
        : await stripe("DELETE", path, undefined, undefined, p.stripe_account_id);
    await save(p, subscriptionValues(sub, p));
  };

  const portalConfiguration = async (on: string): Promise<string> => {
    const { data } = await stripe("GET", "billing_portal/configurations", { active: true, limit: 100 }, undefined, on);
    const found = data.find((c: { metadata?: Record<string, string> }) => c.metadata?.movera === "atleti1");
    if (found) return found.id;
    const created = await stripe("POST", "billing_portal/configurations", {
      features: {
        invoice_history: { enabled: true },
        payment_method_update: { enabled: true },
        customer_update: { enabled: true, allowed_updates: ["email", "address"] },
        subscription_cancel: { enabled: true, mode: "at_period_end" },
      },
      metadata: { movera: "atleti1" },
    }, "portal-atleti1", on);
    return created.id;
  };

  const page = `${config.appUrl}/app/atleta/pagamenti`;
  return {
    /** Pagina di Stripe dove il professionista apre o completa il suo conto. */
    async connect(userId: string, email: string, area: unknown) {
      if (!AREAS.includes(area as string)) throw new UserError("Operazione non valida.");
      const roles: unknown[] = await db(`user_roles?select=id&user_id=${eq(userId)}&role=in.(coach,nutrizionista)`);
      if (!roles.length) throw new UserError("I pagamenti si ricevono solo da coach o nutrizionista.");
      const row = (await accountOf(userId)) ?? (await db("payment_accounts", { method: "POST", body: { user_id: userId } }))[0] as Row;
      let id = row.stripe_account_id;
      if (!id) {
        const [profile] = await db(`profiles?select=full_name&id=${eq(userId)}`);
        const created = await stripeV2("accounts", {
          contact_email: email,
          display_name: profile?.full_name || email,
          // Conto completo del professionista: paga lui i costi di Stripe, e dei saldi negativi risponde Stripe.
          dashboard: "full",
          identity: { country: "IT" },
          configuration: { merchant: { capabilities: { card_payments: { requested: true } } } },
          defaults: { currency: "eur", locales: ["it-IT"], responsibilities: { fees_collector: "stripe", losses_collector: "stripe" } },
        }, `connect-${userId}-${Date.parse(row.updated_at)}`);
        id = created.id as string;
        await patch(`payment_accounts?user_id=${eq(userId)}`, { stripe_account_id: id });
      }
      const back = `${config.appUrl}/app/${area}/pagamenti`;
      const link = await stripeV2("account_links", {
        account: id,
        use_case: {
          type: "account_onboarding",
          account_onboarding: { return_url: `${back}?esito=conto`, refresh_url: `${back}?esito=riprova` },
        },
      });
      return link.url as string;
    },

    async status(userId: string) {
      const row = await accountOf(userId);
      return row ? readAccount(row) : { charges_enabled: false, details_submitted: false };
    },

    /** Pagina di pagamento. Prezzo, durata e conto li decide il database, mai il browser. */
    async buy(athleteId: string, email: string, packageId: unknown) {
      if (typeof packageId !== "string" || !UUID.test(packageId)) throw new UserError("Pacchetto non trovato.");
      const [pack]: Package[] = await db(`athlete_packages?id=${eq(packageId)}`);
      if (!pack) throw new UserError("Pacchetto non più disponibile.");
      const links: unknown[] = await db(`athlete_assignments?select=id&athlete_id=${eq(athleteId)}&professional_id=${eq(pack.professional_id)}&assignment_type=${eq(pack.type)}&status=eq.active`);
      if (!links.length) throw new UserError("Puoi comprare solo da chi ti segue.");
      const row = await accountOf(pack.professional_id);
      const on = row?.stripe_account_id;
      if (!on || !(await readAccount(row)).charges_enabled) throw new UserError("Questo professionista al momento non può ricevere pagamenti.");

      const past: Purchase[] = await db(`athlete_purchases?athlete_id=${eq(athleteId)}&professional_id=${eq(pack.professional_id)}&type=${eq(pack.type)}&status=in.(pending,active,past_due)`);
      // Una pagina di pagamento rimasta aperta farebbe pagare due volte.
      for (const old of past.filter((x) => x.status === "pending")) {
        if (old.stripe_session_id) {
          const path = `checkout/sessions/${encodeURIComponent(old.stripe_session_id)}`;
          const session: Session = await stripe("GET", path, undefined, undefined, old.stripe_account_id);
          if (session.status === "complete") {
            await sync(old);
            throw new UserError("Hai appena pagato un pacchetto: ricarica la pagina per vederlo.");
          }
          if (session.status === "open") await stripe("POST", `${path}/expire`, undefined, undefined, old.stripe_account_id);
        }
        await db(`athlete_purchases?id=${eq(old.id)}&status=eq.pending`, { method: "DELETE" });
      }
      if (past.some((x) => x.renews && (x.status === "past_due" || (x.status === "active" && !x.cancel_at_period_end))))
        throw new UserError("Hai già un pacchetto che si rinnova: disdici il rinnovo prima di sceglierne un altro.");
      const covered = Math.max(0, ...past.map((x) => (x.status === "active" && x.paid_until ? Date.parse(x.paid_until) : 0)));
      if (pack.renews && covered > Date.now() + OVERLAP_DAYS * DAY)
        throw new UserError(`Il tuo pacchetto è valido fino al ${new Date(covered).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}: potrai attivare il rinnovo nell'ultima settimana.`);

      const [created]: Purchase[] = await db("athlete_purchases", { method: "POST", body: {
        athlete_id: athleteId, professional_id: pack.professional_id, package_id: pack.id, type: pack.type, title: pack.title,
        amount_cents: pack.amount_cents, period_unit: pack.period_unit, period_count: pack.period_count, renews: pack.renews, stripe_account_id: on,
      } });
      const metadata = { purchase_id: created.id };
      const session = await stripe("POST", "checkout/sessions", {
        mode: pack.renews ? "subscription" : "payment",
        // Vende il professionista, non Stripe.
        managed_payments: { enabled: false },
        locale: "it",
        customer_email: email,
        line_items: [{ quantity: 1, price_data: {
          currency: "eur", unit_amount: pack.amount_cents,
          product_data: { name: pack.title, ...(pack.description ? { description: pack.description } : {}) },
          ...(pack.renews ? { recurring: { interval: pack.period_unit, interval_count: pack.period_count } } : {}),
        } }],
        billing_address_collection: "required",
        custom_fields: [{ key: "cf", type: "text", optional: true, label: { type: "custom", custom: "Codice fiscale, per la fattura" } }],
        metadata,
        ...(pack.renews ? { subscription_data: { metadata } } : { customer_creation: "always", payment_intent_data: { metadata } }),
        success_url: `${page}?acquisto=${created.id}`,
        cancel_url: page,
      }, `buy-${created.id}`, on);
      await save(created, { stripe_session_id: session.id });
      return session.url as string;
    },

    /** Al ritorno dalla pagina di pagamento, senza aspettare l'avviso di Stripe. */
    async confirm(userId: string, id: unknown) {
      await sync(await purchaseOf(userId, id));
    },

    /** Lo può fare chiunque dei due. */
    async cancel(userId: string, id: unknown) {
      await stop(await purchaseOf(userId, id));
    },

    /** Pagina di Stripe dove l'atleta cambia carta e scarica le ricevute. */
    async portal(userId: string, id: unknown) {
      const p = await purchaseOf(userId, id);
      if (p.athlete_id !== userId || !p.stripe_customer_id) throw new UserError("Non ci sono pagamenti da gestire.");
      const session = await stripe("POST", "billing_portal/sessions", {
        customer: p.stripe_customer_id, locale: "it", return_url: page, configuration: await portalConfiguration(p.stripe_account_id),
      }, undefined, p.stripe_account_id);
      return session.url as string;
    },

    /** Prima di eliminare un account: nessuno deve continuare a pagare. */
    async stopAll(userId: string) {
      const id = encodeURIComponent(userId);
      const rows: Purchase[] = await db(`athlete_purchases?or=(athlete_id.eq.${id},professional_id.eq.${id})&renews=is.true&cancel_at_period_end=is.false&status=in.(active,past_due)`);
      for (const p of rows) await stop(p);
    },

    /** Avviso di Stripe da un conto collegato. Vale solo per gli acquisti fatti su quel conto. */
    async event(event: { type?: string; account?: string; data?: { object?: Record<string, unknown> } }) {
      const on = event.account;
      if (!on) return;
      if (event.type === "account.updated" || event.type === "account.application.deauthorized") {
        const [row]: Row[] = await db(`payment_accounts?stripe_account_id=${eq(on)}`);
        if (!row) return;
        if (event.type === "account.updated") await readAccount(row);
        else await patch(`payment_accounts?user_id=${eq(row.user_id)}`, { stripe_account_id: null, charges_enabled: false, details_submitted: false });
        return;
      }
      if (!/^(checkout\.session|customer\.subscription|charge)\./.test(event.type ?? "")) return;
      const id = (event.data?.object?.metadata as Record<string, string> | undefined)?.purchase_id;
      if (!id || !UUID.test(id)) return; // vendita del professionista fuori da Movera
      const [p]: Purchase[] = await db(`athlete_purchases?id=${eq(id)}&stripe_account_id=${eq(on)}`);
      if (p) await sync(p);
    },
  };
}
