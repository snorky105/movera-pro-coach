import { render, renderContact, type ContactMessage, type Email } from "./template.ts";

export type Config = {
  supabaseUrl: string;
  /** Chiave segreta (sb_secret_...) o service_role storica. */
  serviceKey: string;
  resendKey: string;
  from: string;
  appUrl: string;
  /** Casella che riceve i messaggi del modulo contatti. */
  contactTo: string;
};

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

const BATCH = 10;
const PAUSE_MS = 600; // resta sotto i limiti di frequenza di Resend
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Message = { id: string; kind: string; to: string | null; content: Record<string, unknown> };

/** Invia un'email. `error` assente = consegnata a Resend. */
async function send(message: Message, config: Config, http: Fetch): Promise<{ error?: string; retry?: boolean }> {
  if (!message.to) return { error: "recipient without email" };
  try {
    const res = await http("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.resendKey}`,
        "Content-Type": "application/json",
        // Se un tentativo precedente era riuscito, Resend non spedisce una seconda volta.
        "Idempotency-Key": message.id,
      },
      body: JSON.stringify({ from: config.from, to: [message.to], ...message.content }),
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

  const result = { sent: 0, failed: 0 };
  let first = true;
  const process = async (messages: Message[], finish: string) => {
    for (const message of messages) {
      if (!first) await wait(pause);
      first = false;
      const { error, retry = false } = await send(message, config, http);
      if (error) console.error(`email ${message.id} (${message.kind}): ${error}`);
      result[error ? "failed" : "sent"]++;
      await rpc(finish, { _id: message.id, _error: error ?? null, _retry: retry });
    }
  };

  const emails = (await (await rpc("claim_emails", { _limit: BATCH })).json()) as Email[];
  await process(
    emails.map((e) => ({ id: e.id, kind: e.kind, to: e.recipient, content: render(e, config.appUrl) })),
    "finish_email",
  );
  const contacts = (await (await rpc("claim_contact_messages", { _limit: BATCH })).json()) as ContactMessage[];
  await process(
    contacts.map((m) => ({ id: m.id, kind: "contact", to: config.contactTo, content: renderContact(m) })),
    "finish_contact_message",
  );
  return result;
}
