import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/query";

export const TRIAL_DAYS = 30;

/** Copia per l'interfaccia di `billing_plans`, che è quella che conta. Un test verifica che coincidano. */
export const PLANS = [
  { id: "starter", name: "Starter", euro: 29, maxAthletes: 15, seats: 1 },
  { id: "pro", name: "Pro", euro: 59, maxAthletes: null, seats: 1 },
  { id: "studio", name: "Studio", euro: 149, maxAthletes: null, seats: 3 },
] as const;
/** Studio: oltre ai professionisti compresi, `extra` euro l'uno e `discounted` dopo `discountAfter`. */
export const STUDIO = { included: 3, extra: 39, discountAfter: 10, discounted: 29, max: 20 } as const;
export const studioEuro = (seats: number) =>
  PLANS[2].euro +
  STUDIO.extra * Math.max(0, Math.min(seats, STUDIO.discountAfter) - STUDIO.included) +
  STUDIO.discounted * Math.max(0, seats - STUDIO.discountAfter);
export type PlanId = (typeof PLANS)[number]["id"];
export const planName = (id: string | null) => PLANS.find((p) => p.id === id)?.name ?? "";

type Invite = { id: string; owner: string };
export type Billing = {
  /** Da dove arriva l'accesso adesso. "expired" = sola lettura. */
  source: "studio" | "subscription" | "trial" | "expired";
  plan: PlanId | null;
  max_athletes: number | null;
  athletes: number;
  /** Colleghi inseriti nel proprio studio, titolare escluso. */
  members: number;
  trial_ends_at: string | null;
  has_customer: boolean;
  subscription: { plan: PlanId; seats: number; status: string; current_period_end: string | null; cancel_at_period_end: boolean } | null;
  /** Studio di un collega di cui si fa parte. */
  studio: Invite | null;
  invites: Invite[];
};

export const billingKey = (userId: string | undefined) => ["billing", userId];
export const fetchBilling = async () => unwrap(await supabase.rpc("my_billing")) as unknown as Billing;

/** Giorni interi che mancano, mai negativi. */
export const daysLeft = (until: string | null, now = Date.now()) =>
  until ? Math.max(0, Math.ceil((Date.parse(until) - now) / 864e5)) : 0;

type Action = "checkout" | "change" | "portal" | "cancel";

/** Chiama la funzione `billing`. I suoi errori sono già scritti per l'utente. */
export async function callBilling(action: Action, plan?: PlanId, seats?: number): Promise<{ url?: string }> {
  const { data, error } = await supabase.functions.invoke("billing", { body: { action, plan, seats } });
  if (!error) return data;
  const response = (error as { context?: unknown }).context;
  const body = response instanceof Response ? await response.json().catch(() => null) : null;
  throw new Error(body?.error ?? "I pagamenti non sono disponibili in questo momento. Riprova più tardi.");
}
