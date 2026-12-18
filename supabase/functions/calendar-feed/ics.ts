// Dagli eventi di calendar_feed() al formato iCalendar (RFC 5545).
export type FeedEvent = {
  id: string;
  kind: "workout" | "appointment";
  /** Giorno per gli allenamenti, istante per gli appuntamenti. */
  start: string;
  updated_at: string;
  title: string;
  person?: string | null;
  minutes?: number;
  place?: string | null;
  cancelled?: boolean;
};

/** Nei testi barra, punto e virgola, virgola e a capo vanno protetti: un titolo non può aggiungere righe. */
export const escapeText = (text: string) =>
  text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n")
    // deno-lint-ignore no-control-regex
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");

/** Righe di al massimo 75 byte, senza spezzare un carattere. */
export function fold(line: string): string {
  const encoder = new TextEncoder();
  const lines = [""];
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 75) {
      lines.push(" ");
      size = 1;
    }
    lines[lines.length - 1] += char;
    size += bytes;
  }
  return lines.join("\r\n");
}

const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, "");
const day = (ms: number) => utc(ms).slice(0, 8);
const DAY = 86_400_000;

function eventLines(e: FeedEvent): string[] {
  const start = Date.parse(e.start);
  const allDay = e.kind === "workout";
  const title = allDay ? (e.person ? `${e.person}: ${e.title}` : e.title) : [e.title, e.person].filter(Boolean).join(" - ");
  return [
    "BEGIN:VEVENT",
    `UID:${e.id}@movera`,
    `DTSTAMP:${utc(Date.parse(e.updated_at))}`,
    ...(allDay
      ? [`DTSTART;VALUE=DATE:${day(start)}`, `DTEND;VALUE=DATE:${day(start + DAY)}`, "TRANSP:TRANSPARENT"] // non occupa la giornata
      : [`DTSTART:${utc(start)}`, `DTEND:${utc(start + (e.minutes ?? 60) * 60_000)}`]),
    `SUMMARY:${escapeText(e.cancelled ? `Annullato: ${title}` : title)}`,
    ...(e.place ? [`LOCATION:${escapeText(e.place)}`] : []),
    `STATUS:${e.cancelled ? "CANCELLED" : "CONFIRMED"}`,
    "END:VEVENT",
  ];
}

export function buildCalendar(events: FeedEvent[]): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Movera//Calendario//IT",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Movera",
    // Ogni quanto conviene rileggerlo: lo rispettano Apple e Outlook, Google decide da sé.
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
    ...events.flatMap(eventLines),
    "END:VCALENDAR",
  ].map((line) => `${fold(line)}\r\n`).join("");
}
