/** '' -> null; accetta la virgola decimale; NaN se non è un numero. */
export function parseNumber(value: string): number | null {
  const v = value.trim().replace(",", ".");
  return v === "" ? null : Number(v);
}

export const toInput = (n: number | null | undefined) => (n == null ? "" : String(n));

export const formatNumber = (n: number, digits = 1) =>
  n.toLocaleString("it-IT", { maximumFractionDigits: digits });

/** Es. "1 porzione" o "3 porzioni". */
export const count = (n: number, one: string, many: string) => `${formatNumber(n)} ${n === 1 ? one : many}`;

type Range = { label: string; min: number; max: number; integer?: boolean };

/** Messaggio d'errore per il primo valore fuori intervallo, o null se sono tutti validi. */
export function rangeError(checks: [number | null, Range][]): string | null {
  for (const [value, { label, min, max, integer }] of checks) {
    if (value === null) continue;
    if (!(value >= min && value <= max)) return `${label}: inserisci un valore tra ${min} e ${max}.`;
    if (integer && !Number.isInteger(value)) return `${label}: inserisci un numero intero.`;
  }
  return null;
}
