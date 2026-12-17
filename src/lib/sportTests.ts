import { formatDuration } from "@/lib/effort";
import { formatNumber, parseNumber } from "@/lib/numbers";

/** Gradi francesi di arrampicata; nel database si salva la posizione, da 1. */
export const GRADES = [
  "4a", "4b", "4c", "5a", "5b", "5c",
  ...["6", "7", "8", "9"].flatMap((n) => ["a", "a+", "b", "b+", "c", "c+"].map((l) => n + l)),
].slice(0, -1); // il 9c+ non esiste

export type Unit = "time" | "kg" | "cm" | "m" | "reps" | "w" | "bpm" | "kmh" | "mh" | "grade";
const SUFFIX: Record<Unit, string> = {
  time: "", kg: " kg", cm: " cm", m: " m", reps: " rip.", w: " W", bpm: " bpm", kmh: " km/h", mh: " m/h", grade: "",
};

export type SportTest = {
  label: string;
  unit: Unit;
  min: number;
  max: number;
  /** Nei tempi vince il valore più basso. */
  lower?: boolean;
  /** Dato di riferimento, non un primato: conta l'ultimo valore. */
  reference?: boolean;
  how?: string;
};

const race = (label: string, min: number, max: number, how?: string): SportTest => ({ label, unit: "time", min, max, lower: true, how });
const hold = (label: string, max: number, how?: string): SportTest => ({ label, unit: "time", min: 1, max, how });
const lift = (label: string, how?: string): SportTest => ({ label, unit: "kg", min: 1, max: 600, how });
const added = (label: string, how: string): SportTest => ({ label, unit: "kg", min: 0, max: 200, how });
const count = (label: string, max: number, how?: string): SportTest => ({ label, unit: "reps", min: 1, max, how });
const grade = (label: string): SportTest => ({ label, unit: "grade", min: 1, max: GRADES.length });

/** Tutti i test. La chiave finisce nel database: non va cambiata. */
export const TESTS = {
  // Forza
  "squat-1rm": lift("Squat, massimale"),
  "front-squat-1rm": lift("Front squat, massimale"),
  "bench-1rm": lift("Panca, massimale"),
  "deadlift-1rm": lift("Stacco, massimale"),
  "press-1rm": lift("Military press, massimale"),
  "snatch-1rm": lift("Strappo, massimale"),
  "clean-jerk-1rm": lift("Slancio, massimale"),
  "clean-1rm": lift("Girata, massimale"),
  "pull-up-added-1rm": added("Trazione zavorrata, massimale", "Solo il peso aggiunto, una ripetizione."),
  "dip-added-1rm": added("Dip zavorrato, massimale", "Solo il peso aggiunto, una ripetizione."),
  "max-hang": added("Sospensione su tacca 20 mm", "Peso aggiunto massimo che tieni per 7 secondi, a due mani."),
  // Ripetizioni e tenute
  "pull-ups": count("Trazioni di fila", 100),
  "push-ups": count("Piegamenti di fila", 300),
  dips: count("Dip di fila", 150),
  "muscle-ups": count("Muscle up di fila", 50),
  "burpees-3min": count("Burpee in 3 minuti", 120),
  "punches-30s": count("Colpi al sacco in 30 secondi", 300),
  cindy: count("Cindy", 1200, "20 minuti: 5 trazioni, 10 piegamenti, 15 squat. Conta le ripetizioni totali."),
  plank: hold("Plank", 3600),
  "wall-sit": hold("Sedia al muro", 1800),
  "handstand-hold": hold("Verticale libera", 900),
  "l-sit": hold("L-sit", 300),
  "front-lever": hold("Front lever", 120),
  "dead-hang": hold("Sospensione alla sbarra", 900),
  "balance-one-leg": hold("Equilibrio su una gamba, occhi chiusi", 600, "Scrivi la gamba peggiore."),
  // Benchmark
  fran: race("Fran", 90, 1800, "21-15-9 di thruster (43/30 kg) e trazioni."),
  grace: race("Grace", 50, 1200, "30 slanci (61/43 kg)."),
  murph: race("Murph", 1200, 7200, "1,6 km, 100 trazioni, 200 piegamenti, 300 squat, 1,6 km."),
  "hyrox-race": race("Gara Hyrox", 3000, 14400),
  "ski-1000": race("SkiErg 1000 m", 150, 600),
  "row-1000": race("Vogatore 1000 m", 150, 600),
  "row-2000": race("Vogatore 2000 m", 330, 1200),
  // Corsa
  "sprint-10": race("Sprint 10 m", 1.3, 5),
  "sprint-30": race("Sprint 30 m", 3.3, 10),
  "run-100": race("100 m", 9, 30),
  "run-200": race("200 m", 18, 70),
  "run-400": race("400 m", 40, 180),
  "run-800": race("800 m", 95, 420),
  "run-1500": race("1500 m", 200, 900),
  "run-5k": race("5 km", 720, 4500),
  "run-10k": race("10 km", 1500, 9000),
  "run-21k": race("Mezza maratona", 3300, 18000),
  "run-42k": race("Maratona", 7000, 32400),
  cooper: { label: "Test di Cooper", unit: "m", min: 800, max: 5000, how: "Distanza percorsa in 12 minuti." },
  "climb-rate": { label: "Velocità in salita", unit: "mh", min: 100, max: 2500, how: "Metri di dislivello in un'ora, su una salita di almeno 20 minuti." },
  "trail-longest": { label: "Uscita più lunga", unit: "m", min: 1000, max: 400000, how: "Distanza in metri." },
  // Ciclismo
  ftp: { label: "FTP", unit: "w", min: 50, max: 600, how: "95% della potenza media di una prova massimale di 20 minuti." },
  "power-5min": { label: "Potenza 5 minuti", unit: "w", min: 50, max: 800 },
  "power-5s": { label: "Potenza 5 secondi", unit: "w", min: 100, max: 2500 },
  // Nuoto
  "swim-50": race("50 m stile", 20, 180),
  "swim-100": race("100 m stile", 45, 420),
  "swim-200": race("200 m stile", 100, 900),
  "swim-400": race("400 m stile", 215, 1800),
  "swim-1500": race("1500 m stile", 860, 5400),
  // Triathlon
  "tri-sprint": race("Triathlon sprint", 3000, 10800),
  "tri-olympic": race("Triathlon olimpico", 6000, 18000),
  "tri-70-3": race("Triathlon 70.3", 12600, 32400),
  // Campo
  "yoyo-ir1": { label: "Yo-Yo IR1", unit: "m", min: 80, max: 4000, how: "Distanza totale raggiunta." },
  bronco: race("Bronco", 240, 600, "5 volte 20, 40 e 60 metri, andata e ritorno."),
  "t-test": race("T-test di agilità", 7, 25),
  "lane-agility": race("Lane agility", 9, 25),
  "spider-test": race("Spider test", 12, 40, "Raccogli le 5 palline del campo, una alla volta."),
  "serve-speed": { label: "Velocità del servizio", unit: "kmh", min: 30, max: 270 },
  "smash-speed": { label: "Velocità dello smash", unit: "kmh", min: 30, max: 250 },
  "medball-throw": { label: "Lancio palla medica 3 kg", unit: "cm", min: 100, max: 2500 },
  // Salti e mobilità
  cmj: { label: "Salto verticale (CMJ)", unit: "cm", min: 5, max: 120, how: "Contromovimento, mani sui fianchi." },
  "spike-reach": { label: "Altezza in attacco", unit: "cm", min: 180, max: 400 },
  "block-reach": { label: "Altezza a muro", unit: "cm", min: 170, max: 390 },
  "long-jump": { label: "Salto in lungo", unit: "cm", min: 100, max: 900 },
  "high-jump": { label: "Salto in alto", unit: "cm", min: 60, max: 250 },
  "shot-put": { label: "Getto del peso", unit: "cm", min: 200, max: 2400 },
  "broad-jump": { label: "Salto in lungo da fermo", unit: "cm", min: 50, max: 400 },
  "side-jumps-60s": count("Salti laterali in 60 secondi", 200),
  "sit-reach": { label: "Piegamento in avanti da seduti", unit: "cm", min: -40, max: 50, how: "Zero alla punta dei piedi, positivo se la superi." },
  // Arrampicata
  "lead-grade": grade("Grado in falesia"),
  "boulder-grade": grade("Grado boulder"),
  // Frequenza cardiaca
  "hr-max": { label: "Frequenza massima", unit: "bpm", min: 120, max: 230, reference: true },
  "hr-rest": { label: "Frequenza a riposo", unit: "bpm", min: 28, max: 110, reference: true },
} satisfies Record<string, SportTest>;
export type TestId = keyof typeof TESTS;

export const testOf = (id: TestId): SportTest => TESTS[id];

/** "11,42", "1:35", "1:05,3", "1:02:05". Un numero solo sono secondi. '' -> null, NaN se non valido. */
export function parseClock(value: string): number | null {
  const v = value.trim().replace(",", ".");
  if (!v) return null;
  if (!/^(\d+:)?(\d{1,3}:)?\d{1,4}(\.\d{1,2})?$/.test(v)) return NaN;
  const parts = v.split(":").map(Number);
  if (parts.slice(1).some((p) => p >= 60)) return NaN;
  return Math.round(parts.reduce((total, p) => total * 60 + p, 0) * 100) / 100;
}

export function formatClock(seconds: number): string {
  if (seconds < 60) return `${formatNumber(seconds, 2)} s`;
  const hundredths = Math.round((seconds % 1) * 100);
  return formatDuration(Math.floor(seconds)) + (hundredths ? `,${String(hundredths).padStart(2, "0")}` : "");
}

export function formatTest(id: TestId, value: number): string {
  const { unit } = TESTS[id];
  if (unit === "time") return formatClock(value);
  if (unit === "grade") return GRADES[value - 1] ?? "-";
  return formatNumber(value, 2) + SUFFIX[unit];
}

/** Valore pronto da salvare, oppure il messaggio d'errore. */
export function readTest(id: TestId, text: string): { value?: number; error?: string } {
  const { unit, min, max, label } = testOf(id);
  const value = unit === "time" ? parseClock(text) : parseNumber(text);
  if (value === null) return { error: "Inserisci il risultato." };
  if (!(value >= min && value <= max))
    return { error: `${label}: inserisci un valore tra ${formatTest(id, min)} e ${formatTest(id, max)}.` };
  return { value };
}

export const isBetter = (id: TestId, value: number, than: number) => (testOf(id).lower ? value < than : value > than);

type Result = { test: string; test_date: string; value: number };
export const resultsOf = <T extends Result>(results: T[], id: TestId) => results.filter((r) => r.test === id);

/** Il primato; per i dati di riferimento, l'ultimo valore. `results` in ordine di data. */
export function bestOf<T extends Result>(results: T[], id: TestId): T | undefined {
  const own = resultsOf(results, id);
  if (testOf(id).reference) return own[own.length - 1];
  return own.reduce<T | undefined>((best, r) => (best && !isBetter(id, r.value, best.value) ? best : r), undefined);
}
