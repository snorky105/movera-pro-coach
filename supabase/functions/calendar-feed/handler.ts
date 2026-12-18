import { buildCalendar, type FeedEvent } from "./ics.ts";

type Config = { supabaseUrl: string; serviceKey: string };
const text = (status: number, body: string) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/** GET .../calendar-feed/<codice>.ics. Il codice è l'unica chiave: non va mai scritto nei log. */
export async function handle(req: Request, { supabaseUrl, serviceKey }: Config): Promise<Response> {
  if (req.method !== "GET" && req.method !== "HEAD") return text(405, "Metodo non consentito");
  const token = /\/([0-9a-f]{64})(?:\.ics)?$/.exec(new URL(req.url).pathname)?.[1];
  if (!token) return text(400, "Link del calendario non valido");

  const res = await fetch(`${supabaseUrl}/rest/v1/rpc/calendar_feed`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      // Le chiavi nuove (sb_secret_) non sono JWT e vanno solo in apikey.
      ...(serviceKey.startsWith("sb_") ? {} : { Authorization: `Bearer ${serviceKey}` }),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ _token: token }),
  });
  if (!res.ok) {
    console.error("calendar_feed:", res.status, await res.text());
    return text(500, "Calendario non disponibile");
  }
  const events = (await res.json()) as FeedEvent[] | null;
  if (!events) return text(404, "Calendario non trovato: il link potrebbe essere stato rigenerato");
  return new Response(req.method === "HEAD" ? null : buildCalendar(events), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="movera.ics"',
      "Cache-Control": "private, max-age=300",
    },
  });
}
