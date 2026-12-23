import { supabase } from "@/integrations/supabase/client";
import { addDays } from "@/lib/dates";
import type { ExerciseKind } from "@/lib/effort";
import { MUSCLES, musclesOf, normalizeName, type Muscle } from "@/lib/muscles";
import { formatNumber } from "@/lib/numbers";
import { fetchAll, unwrap } from "@/lib/query";
import { setLogsKey } from "@/lib/setLogs";
import { DEFAULT_RULES, type VolumeRules } from "@/lib/volumeRules";

/* ---------- Serie per muscolo ---------- */

type CountedExercise = {
  exercise_name: string;
  kind: ExerciseKind;
  sets: number | null;
  muscle?: string | null;
  secondary_muscles?: string[] | null;
};
export type Volume = { sets: Partial<Record<Muscle, number>>; unknown: string[] };

/** Serie per muscolo; `unknown` sono gli esercizi di forza senza muscolo. `rules` è come conta il coach. */
export function volumeOf(exercises: CountedExercise[], rules: VolumeRules = DEFAULT_RULES): Volume {
  const sets: Volume["sets"] = {};
  const unknown = new Set<string>();
  const add = (m: Muscle, n: number) => (sets[m] = (sets[m] ?? 0) + n);
  for (const e of exercises) {
    const name = e.exercise_name.trim();
    const count = e.sets;
    if (!name || !count) continue;
    const worked = musclesOf(e);
    if (worked) {
      add(worked.primary, count);
      worked.secondary.forEach((m) => {
        const share = rules.muscles[m] ?? rules.secondary;
        if (share) add(m, count * share);
      });
    } else if (e.kind === "load") unknown.add(name);
  }
  return { sets, unknown: [...unknown] };
}

export const musclesIn = (...volumes: Volume[]): Muscle[] => MUSCLES.filter((m) => volumes.some((v) => v.sets[m]));

/* ---------- Durata della sessione ---------- */

const REP_SECONDS = 3;
const DEFAULT_REPS = 10;
export const DEFAULT_REST = 90;
/** Tra un esercizio e l'altro: spostarsi, preparare i pesi, serie di avvicinamento. */
const CHANGE_SECONDS = 120;
/** Sulle distanze brevi (slitte, trasporti, scatti) l'errore è piccolo: mezzo secondo al metro. */
const SECONDS_PER_METER = 0.5;
const SHORT_METERS = 1000;

const average = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

/** Secondi di lavoro di una serie: "8-10", "12/10/8", "6+6", "30 sec", "max". */
export function repsSeconds(reps: string | null): number {
  const text = (reps ?? "").toLowerCase();
  const timed = /(\d+)\s*(?:s\b|sec|"|'')/.exec(text);
  if (timed) return Number(timed[1]);
  const count = (part: string) => {
    const range = /(\d+)\s*[-–]\s*(\d+)/.exec(part);
    if (range) return (Number(range[1]) + Number(range[2])) / 2;
    const single = /\d+/.exec(part);
    return single ? Number(single[0]) : DEFAULT_REPS;
  };
  return average(text.split(/[,/]/).map((g) => g.split("+").reduce((s, p) => s + count(p), 0))) * REP_SECONDS;
}

type TimedExercise = {
  kind: ExerciseKind;
  sets: number | null;
  reps: string | null;
  distance_m: number | null;
  duration_s: number | null;
  rest_seconds: number | null;
  /** Altre serie dell'esercizio della riga prima: in mezzo c'è un recupero, non un cambio. */
  continues?: boolean;
};

/**
 * Minuti stimati di un allenamento, arrotondati a 5. null se non ci sono esercizi o se c'è una
 * distanza lunga senza durata: a piedi, in bici o in acqua i tempi sono troppo diversi.
 */
export function sessionMinutes(exercises: TimedExercise[]): number | null {
  const unknown = (e: TimedExercise) => !e.duration_s && (e.distance_m ?? 0) >= SHORT_METERS;
  if (!exercises.length || exercises.some(unknown)) return null;
  const seconds = exercises.reduce((total, e, i) => {
    const sets = e.sets || 1;
    const byDistance = e.distance_m && e.distance_m * SECONDS_PER_METER;
    const work = e.duration_s || byDistance || (e.kind === "load" ? repsSeconds(e.reps) : 60);
    const rest = e.rest_seconds ?? (e.kind === "load" ? DEFAULT_REST : 0);
    return total + sets * work + (sets - 1) * rest + (i === 0 ? 0 : e.continues ? rest : CHANGE_SECONDS);
  }, 0);
  return Math.max(5, Math.round(seconds / 300) * 5);
}

export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
}

/* ---------- Serie eseguite ---------- */

export const trainingKey = (athleteId: string) => [...setLogsKey(athleteId), "storico"];

export function fetchTrainingLogs(athleteId: string, from: string) {
  return fetchAll((a, b) =>
    supabase
      .from("workout_set_logs")
      .select("id, workout_exercise_id, exercise_name, log_date, reps, load_kg, duration_s")
      .eq("athlete_id", athleteId)
      .gte("log_date", from)
      .order("log_date")
      .order("id")
      .range(a, b),
  );
}
export type TrainingLog = Awaited<ReturnType<typeof fetchTrainingLogs>>[number];

/** Lunedì della settimana di un giorno. */
export const mondayOf = (day: string) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

type KnownExercise = Omit<CountedExercise, "sets"> & { id: string };

/** Serie fatte per muscolo. Se l'esercizio della scheda è poi cambiato, vale il nome registrato allora. */
export function doneVolume(logs: TrainingLog[], exercises: KnownExercise[], rules?: VolumeRules): Volume {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  return volumeOf(
    logs
      .filter((l) => l.reps !== 0)
      .map((l) => {
        const e = l.workout_exercise_id ? byId.get(l.workout_exercise_id) : undefined;
        const same = e && normalizeName(e.exercise_name) === normalizeName(l.exercise_name);
        return same ? { ...e, sets: 1 } : { exercise_name: l.exercise_name, kind: e?.kind ?? "load", sets: 1 };
      }),
    rules,
  );
}

/* ---------- Progressi e record ---------- */

type DoneSet = { reps: number | null; load_kg: number | null };

/** Massimale stimato (Epley). Oltre le 12 ripetizioni la stima non è affidabile. */
export function estimatedMax({ reps, load_kg }: DoneSet): number | null {
  if (!reps || !load_kg || reps > 12) return null;
  return reps === 1 ? load_kg : load_kg * (1 + reps / 30);
}

const highest = (values: (number | null)[]) => {
  const known = values.filter((v): v is number => v !== null);
  return known.length ? Math.max(...known) : null;
};
const tonnage = (sets: DoneSet[]) => {
  const loaded = sets.filter((s) => s.reps && s.load_kg);
  return loaded.length ? loaded.reduce((sum, s) => sum + s.reps! * s.load_kg!, 0) : null;
};

export const METRICS = {
  max: { label: "Massimale stimato", unit: "kg", of: (sets: DoneSet[]) => highest(sets.map(estimatedMax)) },
  load: {
    label: "Carico migliore",
    unit: "kg",
    of: (sets: DoneSet[]) => highest(sets.map((s) => (s.reps === 0 ? null : s.load_kg || null))),
  },
  volume: { label: "Volume", unit: "kg", of: tonnage },
  reps: { label: "Ripetizioni migliori", unit: "rip.", of: (sets: DoneSet[]) => highest(sets.map((s) => s.reps || null)) },
} as const;
export type Metric = keyof typeof METRICS;

export type Session = { day: string } & Record<Metric, number | null>;
export type ExerciseHistory = { key: string; name: string; sessions: Session[] };

/** Storico per nome di esercizio, così prosegue da una scheda all'altra. Prima i più allenati. */
export function exerciseHistories(logs: TrainingLog[]): ExerciseHistory[] {
  const groups = new Map<string, { name: string; days: Map<string, DoneSet[]> }>();
  for (const l of logs) {
    if (!l.reps) continue;
    const key = normalizeName(l.exercise_name);
    const group = groups.get(key) ?? { name: l.exercise_name, days: new Map<string, DoneSet[]>() };
    groups.set(key, group);
    const day = group.days.get(l.log_date);
    if (day) day.push(l);
    else group.days.set(l.log_date, [l]);
  }
  return [...groups]
    .map(([key, { name, days }]) => ({
      key,
      name,
      sessions: [...days]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([day, sets]) => ({
          day,
          max: METRICS.max.of(sets),
          load: METRICS.load.of(sets),
          volume: METRICS.volume.of(sets),
          reps: METRICS.reps.of(sets),
        })),
    }))
    .sort((a, b) => b.sessions.length - a.sessions.length || a.name.localeCompare(b.name));
}

/** Testo del record battuto, o null. Serve almeno una sessione precedente con cui confrontarsi. */
export function newRecord(previous: DoneSet[], current: DoneSet[]): string | null {
  const beaten = (m: Metric) => {
    const before = METRICS[m].of(previous);
    const now = METRICS[m].of(current);
    return before !== null && now !== null && now > before ? now : null;
  };
  const load = beaten("load");
  if (load !== null) return `${formatNumber(load, 2)} kg, il carico più alto finora`;
  const max = beaten("max");
  if (max !== null) return `massimale stimato ${formatNumber(max)} kg`;
  // Le ripetizioni da sole contano solo a corpo libero.
  const reps = [...previous, ...current].some((s) => s.load_kg) ? null : beaten("reps");
  return reps !== null ? `${reps} ripetizioni, il massimo finora` : null;
}

/** Serie di un esercizio prima di un giorno, dalla più pesante. */
export async function fetchPreviousSets(athleteId: string, exerciseName: string, before: string): Promise<DoneSet[]> {
  return unwrap(
    await supabase
      .from("workout_set_logs")
      .select("reps, load_kg")
      .eq("athlete_id", athleteId)
      .eq("exercise_name", exerciseName)
      .lt("log_date", before)
      .order("load_kg", { ascending: false, nullsFirst: false })
      .order("reps", { ascending: false, nullsFirst: false })
      .limit(1000),
  );
}
