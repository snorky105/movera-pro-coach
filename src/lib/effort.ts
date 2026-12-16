import type { Enums } from "@/integrations/supabase/types";
import { formatNumber, parseNumber } from "@/lib/numbers";

/** Come si misura un esercizio. Nel database distanza in metri, durata in secondi, ritmo in secondi al km. */
export type ExerciseKind = Enums<"exercise_kind">;

export const KINDS: Record<ExerciseKind, { label: string; distance: string; pace?: string }> = {
  load: { label: "Forza", distance: "Distanza (m)" },
  run: { label: "Corsa", distance: "Distanza (km)", pace: "Ritmo (min/km)" },
  swim: { label: "Nuoto", distance: "Distanza (m)", pace: "Ritmo (min/100 m)" },
  bike: { label: "Ciclismo", distance: "Distanza (km)", pace: "Velocità (km/h)" },
  time: { label: "A tempo o distanza", distance: "Distanza (m)" },
};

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

export const formatDistance = (m: number, kind: ExerciseKind) =>
  kind === "swim" || m < 1000 ? `${plain(m)} m` : `${plain(m / 1000)} km`;

/** "400 m", "10 km" o solo il numero, nell'unità usata dallo sport. Restituisce metri. */
export function parseDistance(value: string, kind: ExerciseKind): number | null {
  const v = value.trim().toLowerCase();
  if (!v) return null;
  const match = /^(\d+(?:[.,]\d+)?)\s*(km|m)?$/.exec(v);
  if (!match) return NaN;
  const n = parseNumber(match[1])!;
  const unit = match[2] ?? (kind === "run" || kind === "bike" ? "km" : "m");
  return unit === "km" ? Math.round(n * 1000) : n;
}

/** All'uscita dal campo mostra il valore come è stato capito: "10" diventa "10 km". */
export const tidy = (text: string, value: number | null, format: (n: number) => string) =>
  value !== null && Number.isFinite(value) && value > 0 ? format(value) : text;

/** Ritmo nell'unità dello sport, senza unità di misura: è il testo del campo. */
export function paceToInput(secondsPerKm: number | null | undefined, kind: ExerciseKind): string {
  if (secondsPerKm == null) return "";
  if (kind === "bike") return plain(Math.round((3600 / secondsPerKm) * 10) / 10);
  return formatDuration(kind === "swim" ? secondsPerKm / 10 : secondsPerKm);
}

export function parsePace(value: string, kind: ExerciseKind): number | null {
  if (kind === "bike") {
    const speed = parseNumber(value);
    return speed === null ? null : Math.round((3600 / speed) * 1000) / 1000;
  }
  const seconds = parseDuration(value);
  return seconds === null ? null : kind === "swim" ? seconds * 10 : seconds;
}

/** "4:30/km", "1:45/100 m", "32,5 km/h" */
export function formatPace(secondsPerKm: number, kind: ExerciseKind): string {
  if (kind === "bike") return `${formatNumber(3600 / secondsPerKm)} km/h`;
  return paceToInput(secondsPerKm, kind) + (kind === "swim" ? "/100 m" : "/km");
}

/** Ritmo risultante da distanza e tempo, per i soli sport che lo usano. */
export function describePace(
  distance: number | null | undefined,
  duration: number | null | undefined,
  kind: ExerciseKind,
): string | null {
  if (!KINDS[kind].pace || !(distance && duration && distance > 0 && duration > 0)) return null;
  return formatPace((duration * 1000) / distance, kind);
}
