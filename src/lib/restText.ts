/** Recupero scritto dal coach: il testo resta com'è, i secondi servono al timer e alla durata stimata. */

export const REST_MAX = 40;

const SECONDS = /^(\d+)\s*(?:s|sec|secondi|")$/;
const MINUTES = /^(\d+(?:[.,]\d+)?)\s*(?:m|min|minuti|minuto|')$/;
const BOTH = /^(\d+)\s*(?:m|min|minuti|minuto|'|:)\s*([0-5]?\d)\s*(?:s|sec|secondi|")?$/;

/** Apici tipografici e doppi apici semplici diventano ' e ". */
const clean = (text: string) =>
  text.trim().toLowerCase().replace(/[’‘′`´]/g, "'").replace(/[”“″]|''/g, '"').replace(/\s+/g, " ");

function single(text: string): number | null {
  const s = SECONDS.exec(text);
  if (s) return Number(s[1]);
  const m = MINUTES.exec(text);
  if (m) return Math.round(Number(m[1].replace(",", ".")) * 60);
  const b = BOTH.exec(text);
  return b ? Number(b[1]) * 60 + Number(b[2]) : null;
}

const bare = (text: string) => /^\d+$/.test(text);

/** Secondi di un recupero; di un intervallo vale il più lungo. null se è un testo libero ("a sensazione"). */
export function restSeconds(text: string): number | null {
  const parts = clean(text).split(/\s*(?:[-–—]|\ba\b)\s*/);
  if (parts.length > 2) return null;
  // Senza unità sono secondi. In "60-90s" o "2-3'" la prima parte prende l'unità della seconda.
  const last = parts[parts.length - 1];
  const unit = bare(last) ? "s" : (/^\d+(?:[.,]\d+)?\s*(\D+)$/.exec(last)?.[1] ?? "s");
  const values = parts.map((p) => single(bare(p) ? p + unit : p));
  return values.some((v) => v === null) ? null : Math.max(...(values as number[]));
}

/** All'uscita dal campo i numeri senza unità diventano secondi: "90" -> "90s", "60 - 90" -> "60-90s". */
export function tidyRest(text: string): string {
  const t = text.trim();
  return /^\d+(\s*[-–]\s*\d+)?$/.test(t) ? `${t.replace(/\s*[-–]\s*/, "-")}s` : t;
}

/** Recupero da mostrare. Le schede scritte prima del testo libero hanno solo i secondi. */
export const restLabel = (e: { rest?: string | null; rest_seconds: number | null }): string | null =>
  e.rest ?? (e.rest_seconds === null ? null : `${e.rest_seconds}s`);

export function restError(label: string, text: string): string | null {
  if (text.trim().length > REST_MAX) return `${label}, recupero: usa al massimo ${REST_MAX} caratteri.`;
  if ((restSeconds(text) ?? 0) > 3600) return `${label}, recupero: al massimo un'ora.`;
  return null;
}
