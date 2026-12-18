// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { feedLinks } from "@/lib/calendarFeed";
import { handle } from "../../supabase/functions/calendar-feed/handler.ts";
import { buildCalendar, escapeText, fold, type FeedEvent } from "../../supabase/functions/calendar-feed/ics.ts";

const workout: FeedEvent = { id: "w1", kind: "workout", start: "2026-12-31", updated_at: "2026-12-18T10:00:00.123+00:00", title: "Scheda A - Gambe", person: null };
const visit: FeedEvent = { id: "a1", kind: "appointment", start: "2027-01-04T17:30:00+00:00", updated_at: "2026-12-18T10:00:00+00:00", minutes: 45, title: "Controllo", person: "Ada", place: "Via Roma 1, Milano" };

describe("formato del calendario", () => {
  it("un allenamento dura tutto il giorno e non occupa la giornata", () => {
    const ics = buildCalendar([workout]);
    for (const line of ["UID:w1@movera", "DTSTAMP:20261218T100000Z", "DTSTART;VALUE=DATE:20261231", "DTEND;VALUE=DATE:20270101", "TRANSP:TRANSPARENT", "SUMMARY:Scheda A - Gambe"])
      expect(ics).toContain(`\r\n${line}\r\n`);
    expect(buildCalendar([{ ...workout, person: "Ada" }])).toContain("SUMMARY:Ada: Scheda A - Gambe");
  });
  it("un appuntamento ha orario, luogo e stato", () => {
    const ics = buildCalendar([visit, { ...visit, id: "a2", cancelled: true }]);
    for (const line of ["DTSTART:20270104T173000Z", "DTEND:20270104T181500Z", "SUMMARY:Controllo - Ada", "LOCATION:Via Roma 1\\, Milano", "STATUS:CONFIRMED", "SUMMARY:Annullato: Controllo - Ada", "STATUS:CANCELLED"])
      expect(ics).toContain(`\r\n${line}\r\n`);
  });
  it("un titolo non può aggiungere righe o eventi", () => {
    expect(escapeText("a\\b;c,d\r\ne\u0007")).toBe("a\\\\b\\;c\\,d\\ne");
    const ics = buildCalendar([{ ...visit, title: "x\r\nEND:VEVENT\nBEGIN:VEVENT" }]);
    expect(ics.match(/^BEGIN:VEVENT/gm)).toHaveLength(1);
  });
  it("righe al massimo di 75 byte, anche con accenti ed emoji", () => {
    const line = `SUMMARY:${"è💪a".repeat(60)}`;
    const parts = fold(line).split("\r\n");
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75);
    expect(parts.map((p, i) => (i ? p.slice(1) : p)).join("")).toBe(line);
  });
  it("un calendario vuoto resta valido", () => {
    expect(buildCalendar([])).toMatch(/^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n[\s\S]*END:VCALENDAR\r\n$/);
  });
});

describe("funzione calendar-feed", () => {
  const token = "ab".repeat(32);
  const call = (path: string, method = "GET", result: Response = Response.json([visit])) => {
    const http = vi.fn(async (..._args: unknown[]) => result);
    vi.stubGlobal("fetch", http);
    return { http, res: handle(new Request(`https://f.example/calendar-feed${path}`, { method }), { supabaseUrl: "https://db", serviceKey: "sb_secret_x" }) };
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("risponde con il calendario di quel codice", async () => {
    const { http, res } = call(`/${token}.ics`);
    const r = await res;
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    expect(await r.text()).toContain("SUMMARY:Controllo - Ada");
    expect(http.mock.calls[0]).toMatchObject(["https://db/rest/v1/rpc/calendar_feed", { body: JSON.stringify({ _token: token }) }]);
  });
  it("un link sbagliato non arriva al database; uno rigenerato non esiste più", async () => {
    for (const path of ["", "/", "/x.ics", `/${token}00.ics`, `/${token.toUpperCase()}.ics`]) {
      const { http, res } = call(path);
      expect((await res).status).toBe(400);
      expect(http).not.toHaveBeenCalled();
    }
    expect((await call(`/${token}.ics`, "GET", Response.json(null)).res).status).toBe(404);
    expect((await call(`/${token}.ics`, "POST").res).status).toBe(405);
  });
  it("se il database non risponde non racconta il perché", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await call(`/${token}.ics`, "GET", new Response("segreto", { status: 500 })).res;
    expect([r.status, await r.text()]).toEqual([500, "Calendario non disponibile"]);
    expect(JSON.stringify(log.mock.calls)).not.toContain(token);
  });
  it("i link portano tutti allo stesso feed", () => {
    const l = feedLinks(token, "https://p.supabase.co/");
    expect(l.https).toBe(`https://p.supabase.co/functions/v1/calendar-feed/${token}.ics`);
    expect(l.webcal).toBe(l.https.replace("https", "webcal"));
    expect(new URL(l.google).searchParams.get("cid")).toBe(l.webcal);
  });
});
