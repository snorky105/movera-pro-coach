import type { Json, Tables } from "@/integrations/supabase/types";
import {
  formatDistance,
  formatDuration,
  parseDistance,
  parseDuration,
  type ExerciseKind,
} from "@/lib/effort";
import { groupExercises } from "@/lib/exerciseGroups";
import { NO_VIDEO, videoError, videoForm, videoPayload, type VideoForm, type VideoRow } from "@/lib/exerciseVideo";
import { isMuscle, type Muscle } from "@/lib/muscles";
import { parseNumber, rangeError, toInput } from "@/lib/numbers";
import { restError, restLabel, restSeconds, tidyRest } from "@/lib/restText";

type Prescription = Pick<
  Tables<"workout_exercises">,
  | "exercise_name"
  | "kind"
  | "sets"
  | "reps"
  | "load_kg"
  | "distance_m"
  | "duration_s"
  | "rest_seconds"
  | "rpe"
  | "notes"
>;
/** Campi arrivati dopo: mancano nei modelli salvati prima che esistessero. */
type Later = Pick<Tables<"workout_exercises">, "muscle" | "secondary_muscles" | "rest" | "techniques" | "technique_note" | "continues" | "video_url" | "video_path">;
/** Blocco di una scheda, con gli id, o di un modello, senza. */
export type BlockData = {
  id?: string;
  title: string;
  notes: string | null;
  exercises: (Prescription & Partial<Later> & { id?: string })[];
};

/** Serie uguali tra loro. Ogni gruppo è una riga nel database, con le sue serie registrate. */
export type SetsForm = {
  key: string;
  /** Assente finché non è salvato. Gli id vanno conservati: le serie registrate li usano. */
  id?: string;
  sets: string;
  reps: string;
  load: string;
  distance: string;
  duration: string;
  rest: string;
  rpe: string;
  techniques: string[];
  techniqueNote: string;
};
export type ExerciseForm = {
  key: string;
  kind: ExerciseKind;
  exercise_name: string;
  notes: string;
  /** Scelti a mano; null = riconosciuti dal nome. */
  muscle: Muscle | null;
  secondary: Muscle[] | null;
  /** Almeno uno; di più quando le serie hanno parametri diversi. */
  groups: SetsForm[];
} & VideoForm;
export type BlockForm = { key: string; id?: string; title: string; notes: string; exercises: ExerciseForm[] };

export type EffortField = "reps" | "load" | "distance" | "duration";
/** Campi che hanno senso per ogni tipo; gli altri non si mostrano e non si salvano. */
export const KIND_FIELDS: Record<ExerciseKind, EffortField[]> = {
  load: ["reps", "load"],
  time: ["duration", "distance", "load"],
};

const newSets = (kind: ExerciseKind, values: Partial<SetsForm> = {}): SetsForm => ({
  sets: kind === "load" ? "3" : "1",
  reps: "",
  load: "",
  distance: "",
  duration: "",
  rest: "",
  rpe: "",
  techniques: [],
  techniqueNote: "",
  ...values,
  key: crypto.randomUUID(),
});

type NewExercise = { muscle?: Muscle | null; sets?: Partial<SetsForm>; video?: VideoRow };
export const newExercise = (kind: ExerciseKind, exercise_name = "", { muscle = null, sets, video = {} }: NewExercise = {}): ExerciseForm => ({
  key: crypto.randomUUID(),
  kind,
  exercise_name,
  notes: "",
  muscle,
  secondary: muscle && [],
  ...videoForm(video),
  groups: [newSets(kind, sets)],
});

/** Altre serie dello stesso esercizio: partono uguali alle ultime, senza tecniche. */
export const splitSets = (e: ExerciseForm): SetsForm[] => [
  ...e.groups,
  newSets(e.kind, { ...e.groups[e.groups.length - 1], id: undefined, load: "", techniques: [], techniqueNote: "" }),
];

export const newBlock = (n: number): BlockForm => ({
  key: crypto.randomUUID(),
  title: `Giorno ${n}`,
  notes: "",
  exercises: [],
});

export const toForm = (blocks?: BlockData[]): BlockForm[] =>
  blocks?.map((b) => ({
    key: b.id ?? crypto.randomUUID(),
    id: b.id,
    title: b.title,
    notes: b.notes ?? "",
    exercises: groupExercises(b.exercises).map((rows) => {
      const [first] = rows;
      return {
        key: first.id ?? crypto.randomUUID(),
        kind: first.kind,
        exercise_name: first.exercise_name,
        notes: rows.map((e) => e.notes).filter(Boolean).join(". "),
        muscle: isMuscle(first.muscle) ? first.muscle : null,
        secondary: first.secondary_muscles?.filter(isMuscle) ?? null,
        ...videoForm(rows.find((e) => e.video_url || e.video_path) ?? {}),
        groups: rows.map((e) => ({
          key: e.id ?? crypto.randomUUID(),
          id: e.id,
          sets: toInput(e.sets),
          reps: e.reps ?? "",
          load: toInput(e.load_kg),
          distance: e.distance_m === null ? "" : formatDistance(e.distance_m),
          duration: e.duration_s === null ? "" : formatDuration(e.duration_s),
          rest: restLabel(e) ?? "",
          rpe: toInput(e.rpe),
          techniques: e.techniques ?? [],
          techniqueNote: e.technique_note ?? "",
        })),
      };
    }),
  })) ?? [newBlock(1)];

/** Contenuto da copiare altrove: senza gli id, che appartengono alla scheda d'origine. */
export const copyBlocks = (blocks: BlockData[]): BlockData[] =>
  blocks.map((b) => ({
    title: b.title,
    notes: b.notes,
    exercises: b.exercises.map((e) => ({
      exercise_name: e.exercise_name,
      kind: e.kind,
      sets: e.sets,
      reps: e.reps,
      load_kg: e.load_kg,
      distance_m: e.distance_m,
      duration_s: e.duration_s,
      rest: e.rest ?? null,
      rest_seconds: e.rest_seconds,
      rpe: e.rpe,
      techniques: e.techniques ?? [],
      technique_note: e.technique_note ?? null,
      notes: e.notes,
      muscle: e.muscle ?? null,
      secondary_muscles: e.secondary_muscles ?? null,
      continues: e.continues ?? false,
      video_url: e.video_url ?? null,
      video_path: e.video_path ?? null,
    })),
  }));

export const DISTANCE_RANGE = { min: 1, max: 1_000_000 };
export const DURATION_RANGE = { min: 1, max: 360_000 };
const outside = (n: number | null, { min, max }: { min: number; max: number }) => n !== null && !(n >= min && n <= max);

/** Errore su distanza e durata, con un messaggio che spiega come scriverle. */
export function effortError(label: string, distance: number | null, duration: number | null): string | null {
  if (outside(distance, DISTANCE_RANGE) || (distance !== null && !Number.isInteger(distance)))
    return `${label}: scrivi la distanza come "400 m" o "10 km".`;
  if (outside(duration, DURATION_RANGE)) return `${label}: scrivi la durata come "1:30" (minuti:secondi) o "1:05:00".`;
  return null;
}

const numbersOf = (kind: ExerciseKind, g: SetsForm) => {
  const uses = (f: EffortField) => KIND_FIELDS[kind].includes(f);
  return {
    sets: parseNumber(g.sets),
    load_kg: uses("load") ? parseNumber(g.load) : null,
    distance_m: uses("distance") ? parseDistance(g.distance) : null,
    duration_s: uses("duration") ? parseDuration(g.duration) : null,
    rest_seconds: restSeconds(g.rest),
    rpe: parseNumber(g.rpe),
  };
};
const contentOf = (e: ExerciseForm, g: SetsForm) => ({
  exercise_name: e.exercise_name.trim(),
  kind: e.kind,
  reps: (KIND_FIELDS[e.kind].includes("reps") && g.reps.trim()) || null,
  rest: tidyRest(g.rest) || null,
  techniques: g.techniques,
  technique_note: g.techniqueNote.trim() || null,
  muscle: e.muscle,
  secondary_muscles: e.muscle && e.secondary,
  continues: g !== e.groups[0],
});

/** Righe della scheda mentre si scrive, per volume e durata: ciò che non è ancora valido conta come vuoto. */
export const draftExercises = (b: BlockForm) =>
  b.exercises.flatMap((e) =>
    e.groups.map((g) => {
      const n = numbersOf(e.kind, g);
      const valid = Object.fromEntries(
        Object.entries(n).map(([k, v]) => [k, v !== null && Number.isFinite(v) && v >= 0 ? v : null]),
      ) as typeof n;
      return { ...contentOf(e, g), ...valid };
    }),
  );

/** Valida i blocchi e li converte nel formato di save_workout_plan. */
export function buildBlocks(blocks: BlockForm[]): { error?: string; blocks?: Json } {
  const out = [];
  for (const b of blocks) {
    if (!b.title.trim()) return { error: "Ogni blocco deve avere un titolo." };
    const exercises = [];
    for (const e of b.exercises) {
      const name = e.exercise_name.trim();
      if (!name) return { error: `${b.title}: c'è un esercizio senza nome.` };
      const problem = videoError(name, e);
      if (problem) return { error: problem };
      for (const [i, g] of e.groups.entries()) {
        const label = e.groups.length > 1 ? `${name}, gruppo ${i + 1}` : name;
        const n = numbersOf(e.kind, g);
        const invalid =
          rangeError([
            [n.sets, { label: `${label}, ${e.kind === "load" ? "serie" : "ripetute"}`, min: 1, max: 50, integer: true }],
            [n.load_kg, { label: `${label}, carico`, min: 0, max: 9999 }],
            [n.rpe, { label: `${label}, RPE`, min: 1, max: 10 }],
          ]) ?? restError(label, g.rest) ?? effortError(label, n.distance_m, n.duration_s);
        if (invalid) return { error: invalid };
        // Note e video sono dell'esercizio: stanno sulla prima riga.
        const video = videoPayload(i === 0 ? e : NO_VIDEO);
        exercises.push({ id: g.id ?? null, ...contentOf(e, g), ...n, notes: (i === 0 && e.notes.trim()) || null, ...video });
      }
    }
    out.push({ id: b.id ?? null, title: b.title.trim(), notes: b.notes.trim() || null, exercises });
  }
  return { blocks: out };
}
