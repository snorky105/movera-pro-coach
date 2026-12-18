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
import { isMuscle, normalizeName, type Muscle } from "@/lib/muscles";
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
  /** Nuovo, con i valori ancora quelli proposti: cambiando esercizio si ripropongono. */
  fresh?: boolean;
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

export type IssueField = "title" | "name" | "video" | "sets" | "reps" | "load" | "rpe" | "rest" | EffortField;
/** Un errore impedisce di salvare; un suggerimento no. */
export type Issue = {
  level: "error" | "tip";
  /** Frase completa, che dice anche di quale esercizio si parla. */
  message: string;
  /** Solo il problema, da mostrare accanto al campo. */
  text: string;
  /** Chiavi del giorno, dell'esercizio e del gruppo di serie. */
  block: string;
  exercise?: string;
  group?: string;
  field?: IssueField;
};

const shortText = (message: string, label: string) => {
  const text = message.startsWith(label) ? message.slice(label.length).replace(/^[,:]\s*/, "") : message;
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** Tutti gli errori della scheda, nell'ordine in cui si leggono. */
export function blockErrors(blocks: BlockForm[]): Issue[] {
  const out: Issue[] = [];
  for (const b of blocks) {
    const add = (message: string | null, field: IssueField, label = "", at: Pick<Issue, "exercise" | "group"> = {}) => {
      if (message) out.push({ level: "error", message, text: shortText(message, label), block: b.key, field, ...at });
    };
    if (!b.title.trim()) add("Ogni giorno deve avere un nome.", "title");
    for (const e of b.exercises) {
      const name = e.exercise_name.trim();
      const exercise = e.key;
      if (!name) add(`${b.title}: c'è un esercizio senza nome.`, "name", b.title, { exercise });
      add(videoError(name, e), "video", name, { exercise });
      for (const [i, g] of e.groups.entries()) {
        const label = e.groups.length > 1 ? `${name}, gruppo ${i + 1}` : name;
        const n = numbersOf(e.kind, g);
        const check = (message: string | null, field: IssueField) => add(message, field, label, { exercise, group: g.key });
        check(rangeError([[n.sets, { label: `${label}, ${e.kind === "load" ? "serie" : "ripetute"}`, min: 1, max: 50, integer: true }]]), "sets");
        check(rangeError([[n.load_kg, { label: `${label}, carico`, min: 0, max: 9999 }]]), "load");
        check(rangeError([[n.rpe, { label: `${label}, RPE`, min: 1, max: 10 }]]), "rpe");
        check(restError(label, g.rest), "rest");
        check(effortError(label, n.distance_m, null), "distance");
        check(effortError(label, null, n.duration_s), "duration");
      }
    }
  }
  return out;
}

/** Dimenticanze probabili: si segnalano, ma la scheda si salva lo stesso. */
export function blockTips(blocks: BlockForm[]): Issue[] {
  const out: Issue[] = [];
  for (const b of blocks) {
    const day = b.title.trim() || "Giorno senza nome";
    const add = (text: string, message: string, at: Partial<Issue> = {}) => out.push({ level: "tip", text, message, block: b.key, ...at });
    if (!b.exercises.length) add("Nessun esercizio.", `${day}: nessun esercizio.`);
    const seen = new Set<string>();
    for (const e of b.exercises) {
      const name = e.exercise_name.trim();
      if (!name) continue;
      const id = normalizeName(name);
      if (seen.has(id)) add("C'è già in questo giorno.", `${day}: ${name} compare più volte.`, { exercise: e.key });
      seen.add(id);
      const empty = e.groups.find((g) => (e.kind === "load" ? !g.reps.trim() : !g.distance.trim() && !g.duration.trim()));
      if (empty) {
        const missing = e.kind === "load" ? "mancano le ripetizioni" : "mancano distanza e durata";
        add(`${missing.charAt(0).toUpperCase()}${missing.slice(1)}.`, `${day}, ${name}: ${missing}.`, { exercise: e.key, group: empty.key });
      }
    }
  }
  return out;
}

/** Valida i giorni e li converte nel formato di save_workout_plan. */
export function buildBlocks(blocks: BlockForm[]): { error?: string; blocks?: Json } {
  const [problem] = blockErrors(blocks);
  if (problem) return { error: problem.message };
  return {
    blocks: blocks.map((b) => ({
      id: b.id ?? null,
      title: b.title.trim(),
      notes: b.notes.trim() || null,
      exercises: b.exercises.flatMap((e) =>
        e.groups.map((g, i) => ({
          id: g.id ?? null,
          ...contentOf(e, g),
          ...numbersOf(e.kind, g),
          // Note e video sono dell'esercizio: stanno sulla prima riga.
          notes: (i === 0 && e.notes.trim()) || null,
          ...videoPayload(i === 0 ? e : NO_VIDEO),
        })),
      ),
    })),
  };
}

/** Il recupero, lo sforzo e le ripetizioni di un gruppo valgono per tutte le serie dell'esercizio. */
export const applyToSets = (e: ExerciseForm, from: SetsForm): ExerciseForm["groups"] =>
  e.groups.map((g) => ({ ...from, key: g.key, id: g.id, sets: g.sets }));

/** Serie, ripetizioni, recupero e RPE di un esercizio per gli altri del giorno dello stesso tipo e con serie tutte uguali. */
export const applyToDay = (exercises: ExerciseForm[], from: ExerciseForm): ExerciseForm[] => {
  const [{ sets, reps, rest, rpe }] = from.groups;
  return exercises.map((e) =>
    e.key === from.key || e.kind !== from.kind || e.groups.length > 1
      ? e
      : { ...e, groups: [{ ...e.groups[0], sets, rest, rpe, ...(e.kind === "load" && { reps }) }] },
  );
};

/** Copia sulla stessa scheda: senza id, perché le serie registrate restano dell'originale. */
export const copyExercise = (e: ExerciseForm): ExerciseForm => ({
  ...e,
  key: crypto.randomUUID(),
  groups: e.groups.map((g) => ({ ...g, key: crypto.randomUUID(), id: undefined })),
});

/** "Giorno 2" diventa "Giorno 4", se è il quarto; gli altri nomi si riconoscono da "(copia)". */
export const copyBlock = (b: BlockForm, n: number): BlockForm => ({
  ...b,
  key: crypto.randomUUID(),
  id: undefined,
  title: /^Giorno \d+$/.test(b.title.trim()) ? `Giorno ${n}` : `${b.title.trim()} (copia)`,
  exercises: b.exercises.map(copyExercise),
});

export const moveItem = <T>(list: T[], from: number, to: number): T[] => {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

/** Porta la scheda a `n` giorni. Si tolgono solo giorni vuoti, dal fondo. */
export function withDays(blocks: BlockForm[], n: number): BlockForm[] {
  const next = [...blocks];
  while (next.length < n) next.push(newBlock(next.length + 1));
  while (next.length > n && isEmptyDay(next[next.length - 1])) next.pop();
  return next;
}
export const isEmptyDay = (b: BlockForm) => !b.exercises.length && !b.notes.trim();

export const countExercises = (n: number) => `${n} ${n === 1 ? "esercizio" : "esercizi"}`;
