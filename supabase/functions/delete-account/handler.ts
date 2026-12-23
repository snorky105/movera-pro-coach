// Eliminazione di un account da parte di un amministratore. L'ordine conta: abbonamento, rinnovi e
// file si possono chiudere solo finché l'account esiste. Se un passo fallisce si può riprovare.
import { type Http, UserError } from "../_shared/stripe.ts";

const BUCKETS = ["progress-photos", "avatars", "exercise-videos"];
const PAGE = 100;

export type Config = { supabaseUrl: string; serviceKey: string };
/** Credenziali di chi chiama: sono loro a decidere se può eliminare, non la chiave del server. */
export type Caller = { authorization: string; apikey: string };

export async function deleteAccount(
  config: Config,
  caller: Caller,
  userId: unknown,
  cancelSubscription: (userId: string) => Promise<void>,
  stopRenewals: (userId: string) => Promise<void>,
  http: Http = fetch,
) {
  if (typeof userId !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(userId))
    throw new UserError("Account non valido.");

  const asCaller = async (name: string) => {
    const res = await http(`${config.supabaseUrl}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: caller.apikey, Authorization: caller.authorization, "Content-Type": "application/json" },
      body: JSON.stringify({ _user_id: userId }),
    });
    if (res.ok) return res.status === 204 ? null : res.json();
    const { code, message } = await res.json().catch(() => ({}));
    if (res.status === 401) throw new UserError("Accedi di nuovo e riprova.");
    // Gli errori sollevati dalle nostre funzioni sono già scritti per chi legge.
    if (["42501", "P0001", "P0002"].includes(code)) throw new UserError(message);
    throw new Error(`${name}: HTTP ${res.status} ${code ?? ""} ${message ?? ""}`);
  };
  const storage = async (method: string, path: string, body: unknown) => {
    const res = await http(`${config.supabaseUrl}/storage/v1/object/${path}`, {
      method,
      headers: {
        apikey: config.serviceKey,
        "Content-Type": "application/json",
        // Le chiavi nuove non sono JWT e vanno solo in `apikey`.
        ...(config.serviceKey.startsWith("sb_") ? {} : { Authorization: `Bearer ${config.serviceKey}` }),
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`storage ${method} ${path}: HTTP ${res.status} ${await res.text()}`);
    return (await res.json()) as { name: string }[];
  };

  // Prima di toccare qualsiasi cosa: il database dice se chi chiama può farlo.
  const { subscription, renewals } = (await asCaller("admin_account_summary")) as { subscription: boolean; renewals?: boolean };
  if (subscription) await cancelSubscription(userId);
  if (renewals) await stopRenewals(userId);
  for (const bucket of BUCKETS) {
    for (;;) {
      const files = await storage("POST", `list/${bucket}`, { prefix: userId, limit: PAGE });
      if (!files.length) break;
      const removed = await storage("DELETE", bucket, { prefixes: files.map((f) => `${userId}/${f.name}`) });
      // Senza questo controllo un file non eliminabile farebbe girare il ciclo all'infinito.
      if (!removed.length) throw new UserError("Alcuni file non sono stati eliminati. Riprova.");
    }
  }
  await asCaller("admin_delete_account");
}
