import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";
import type { AssignmentType } from "@/lib/assignments";
import { formatDate } from "@/lib/dates";
import { callFunction } from "@/lib/functions";
import { count } from "@/lib/numbers";
import { unwrap } from "@/lib/query";

export type Package = Tables<"athlete_packages">;
export type PackageInput = Pick<Package, "title" | "description" | "amount_cents" | "period_unit" | "period_count" | "renews">;
export type Purchase = Tables<"athlete_purchases">;
export type Unit = "month" | "week";
export type Access = "blocked" | "open";

export const PERIODS = [
  { months: 1, label: "Mensile" },
  { months: 3, label: "Trimestrale" },
  { months: 6, label: "Semestrale" },
  { months: 12, label: "Annuale" },
] as const;
export const MAX_COUNT: Record<Unit, number> = { month: 12, week: 52 };

export const formatEuro = (cents: number) =>
  (cents / 100).toLocaleString("it-IT", { style: "currency", currency: "EUR", minimumFractionDigits: cents % 100 ? 2 : 0 });
type Period = { period_unit: string; period_count: number };
export const periodText = ({ period_unit, period_count }: Period) =>
  period_unit === "week" ? count(period_count, "settimana", "settimane") : count(period_count, "mese", "mesi");
/** Es. "90 € ogni 3 mesi" oppure "90 € per 3 mesi". */
export const priceText = (p: Period & { amount_cents: number; renews: boolean }) =>
  `${formatEuro(p.amount_cents)} ${p.renews ? "ogni" : "per"} ${p.period_count === 1 ? (p.period_unit === "week" ? (p.renews ? "settimana" : "1 settimana") : p.renews ? "mese" : "1 mese") : periodText(p)}`;

const SOON = 7 * 864e5;
/** Il rinnovo parte ancora da solo. */
export const isRenewing = (p: Purchase) => p.renews && !p.cancel_at_period_end && (p.status === "active" || p.status === "past_due");
export type State = { label: string; tone: "ok" | "soon" | "bad" | "none"; text: string };
export function purchaseState(p: Purchase, now = Date.now()): State {
  const end = p.paid_until ? Date.parse(p.paid_until) : 0;
  const date = p.paid_until ? formatDate(p.paid_until) : "";
  if (p.status === "refunded") return { label: "Rimborsato", tone: "none", text: "Pagamento rimborsato" };
  if (p.status === "past_due") return { label: "Non pagato", tone: "bad", text: date ? `Rinnovo non riuscito, pagato fino al ${date}` : "Pagamento non riuscito" };
  if (p.status !== "active" || end < now) return { label: "Scaduto", tone: "bad", text: `Scaduto il ${date}` };
  if (isRenewing(p)) return { label: "In regola", tone: "ok", text: `Si rinnova il ${date}` };
  return end - now < SOON ? { label: "In scadenza", tone: "soon", text: `Valido fino al ${date}` } : { label: "In regola", tone: "ok", text: `Valido fino al ${date}` };
}
/** Quello che conta adesso tra gli acquisti di un atleta: il rinnovo in corso, altrimenti il più lontano nel tempo. */
export const currentPurchase = (list: Purchase[]): Purchase | undefined =>
  list.find(isRenewing) ?? [...list].sort((a, b) => (b.paid_until ?? "").localeCompare(a.paid_until ?? ""))[0];

export const paymentsKey = (userId: string | undefined, ...rest: string[]) => ["payments", userId, ...rest];

export const fetchPaymentAccount = async (userId: string) =>
  unwrap(await supabase.from("payment_accounts").select("*").eq("user_id", userId).maybeSingle());
export const fetchPackages = async (professionalId: string, type: AssignmentType) =>
  unwrap(await supabase.from("athlete_packages").select("*").eq("professional_id", professionalId).eq("type", type).order("amount_cents"));
/** Solo quelli pagati almeno una volta: una pagina di pagamento abbandonata non è un acquisto. */
const purchases = async (column: "athlete_id" | "professional_id", id: string) =>
  unwrap(await supabase.from("athlete_purchases").select("*").eq(column, id).order("created_at", { ascending: false })).filter((p) => p.paid_at);
export const fetchSales = (id: string) => purchases("professional_id", id);
export const fetchPurchases = (id: string) => purchases("athlete_id", id);
export const fetchAthletePayments = async () => unwrap(await supabase.rpc("my_athlete_payments"));
export type AthletePayment = Awaited<ReturnType<typeof fetchAthletePayments>>[number];
export const fetchBlocks = async () => unwrap(await supabase.rpc("my_blocks"));

export async function savePackage(id: string | undefined, type: AssignmentType, input: PackageInput) {
  const row: TablesInsert<"athlete_packages"> = { ...input, type };
  unwrap(id
    ? await supabase.from("athlete_packages").update(input).eq("id", id)
    : await supabase.from("athlete_packages").insert(row));
}
export const deletePackage = async (id: string) => unwrap(await supabase.from("athlete_packages").delete().eq("id", id));

export async function saveUnpaidRule(userId: string, exists: boolean, on_unpaid: "notify" | "block") {
  unwrap(exists
    ? await supabase.from("payment_accounts").update({ on_unpaid }).eq("user_id", userId)
    : await supabase.from("payment_accounts").insert({ on_unpaid }));
}
/** `null`: per questo atleta torna a valere la regola generale. */
export async function saveAccess(userId: string, a: Pick<AthletePayment, "athlete_id" | "type" | "access">, access: Access | null) {
  const { athlete_id, type } = a;
  const table = supabase.from("athlete_access");
  if (!access) return void unwrap(await table.delete().eq("professional_id", userId).eq("athlete_id", athlete_id).eq("type", type));
  unwrap(a.access
    ? await table.update({ access }).eq("professional_id", userId).eq("athlete_id", athlete_id).eq("type", type)
    : await table.insert({ athlete_id, type, access }));
}

type Call = { action: "connect"; area: "coach" | "nutrizione" } | { action: "status" } | { action: "buy"; package: string }
  | { action: "portal" | "confirm" | "cancel"; purchase: string };
/** Chiama la funzione `payments`. I suoi errori sono già scritti per l'utente. */
export const callPayments = (body: Call) =>
  callFunction<{ url?: string } | null>("payments", body, "I pagamenti non sono disponibili in questo momento. Riprova più tardi.");
export async function openStripe(body: Call) {
  const url = (await callPayments(body))?.url;
  if (!url) throw new Error("Pagina di Stripe non disponibile. Riprova.");
  window.location.assign(url);
}
