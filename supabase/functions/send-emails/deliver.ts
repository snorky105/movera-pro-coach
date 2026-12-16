import { render, type Email } from "./template.ts";

export type Config = {
  supabaseUrl: string;
  /** Chiave segreta (sb_secret_...) o service_role storica. */
  serviceKey: string;
  resendKey: string;
  from: string;
  appUrl: string;
};

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

const BATCH = 10;
const PAUSE_MS = 600; // resta sotto i limiti di frequenza di Resend
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Invia un'email. `error` assente = consegnata a Resend. */
async function send(email: Email, config: Config, http: Fetch): Promise<{ error?: string; retry?: boolean }> {
  if (!email.recipient) return { error: "recipient without email" };
  try {
    const res = await http("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.resendKey}`,
        "Content-Type": "application/json",
        // Se un tentativo precedente era riuscito, Resend non spedisce una seconda volta.
        "Idempotency-Key": email.id,
      },
      body: JSON.stringify({ from: config.from, to: [email.recipient], ...render(email, config.appUrl) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return {};
    const { name = "" } = (await res.json().catch(() => ({}))) as { name?: string };
    // Stessa chiave con testo diverso (il nome è cambiato): la prima era già stata accettata.
    if (res.status === 409 && name === "invalid_idempotent_request") return {};
    // Chiave o dominio da sistemare (401/403) non dipendono dalla singola email: si ritenta.
    const retry = [401, 403, 409, 429].includes(res.status) || res.status >= 500;
    return { error: `Resend ${res.status} ${name}`.trim(), retry };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e), retry: true };
  }
}

/** Prende un gruppo di email dalla coda, le spedisce e registra l'esito di ognuna. */
export async function deliver(config: Config, http: Fetch = fetch, pause = PAUSE_MS) {
  const rpc = async (name: string, args: unknown) => {
    const res = await http(`${config.supabaseUrl}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: {
        apikey: config.serviceKey,
        "Content-Type": "application/json",
        // Le chiavi nuove non sono JWT e vanno solo in `apikey`.
        ...(config.serviceKey.startsWith("sb_") ? {} : { Authorization: `Bearer ${config.serviceKey}` }),
      },
      body: JSON.stringify(args),
    });
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status} ${await res.text()}`);
    return res;
  };

  const emails = (await (await rpc("claim_emails", { _limit: BATCH })).json()) as Email[];
  const result = { sent: 0, failed: 0 };
  for (const [i, email] of emails.entries()) {
    if (i > 0) await wait(pause);
    const { error, retry = false } = await send(email, config, http);
    if (error) console.error(`email ${email.id} (${email.kind}): ${error}`);
    result[error ? "failed" : "sent"]++;
    await rpc("finish_email", { _id: email.id, _error: error ?? null, _retry: retry });
  }
  return result;
}
