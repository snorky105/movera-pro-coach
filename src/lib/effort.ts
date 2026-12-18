import type { Enums } from "@/integrations/supabase/types";
import { parseNumber } from "@/lib/numbers";

/** Come si misura un esercizio. Nel database distanza in metri, durata in secondi. */
export type ExerciseKind = Enums<"exercise_kind">;

export const KINDS: Record<ExerciseKind, string> = { load: "Forza", time: "A tempo o distanza" };

const pad = (n: number) => String(n).padStart(2, "0");

/** 95 -> "1:35", 3725 -> "1:02:05" */
export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** "1:35", "1:02:05" oppure solo minuti ("45"). '' -> null, NaN se non valido. */
export function parseDuration(value: string): number | null {
  const v = value.trim();
  if (!v) return null;
  if (/^\d{1,4}$/.test(v)) return Number(v) * 60;
  if (!/^\d{1,4}:[0-5]\d(:[0-5]\d)?$/.test(v)) return NaN;
  const parts = v.split(":").map(Number);
  return parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
}

// Senza separatore delle migliaia: il testo deve poter essere riletto da parseDistance.
const plain = (n: number) => String(n).replace(".", ",");

export const formatDistance = (m: number, inMeters = false) => (inMeters || m < 1000 ? `${plain(m)} m` : `${plain(m / 1000)} km`);

/** "400 m", "10 km" o solo il numero, nell'unità indicata. Restituisce metri. */
export function parseDistance(value: string, defaultUnit: "m" | "km" = "m"): number | null {
  const v = value.trim().toLowerCase();
  if (!v) return null;
  const match = /^(\d+(?:[.,]\d+)?)\s*(km|m)?$/.exec(v);
  if (!match) return NaN;
  const n = parseNumber(match[1])!;
  return (match[2] ?? defaultUnit) === "km" ? Math.round(n * 1000) : n;
}

/** All'uscita dal campo mostra il valore come è stato capito: "10" diventa "10 m". */
export const tidy = (text: string, value: number | null, format: (n: number) => string) =>
  value !== null && Number.isFinite(value) && value > 0 ? format(value) : text;

/** "4:30/km" */
export const formatPace = (seconds: number, per: "km" | "100 m") => `${formatDuration(seconds)}/${per}`;
