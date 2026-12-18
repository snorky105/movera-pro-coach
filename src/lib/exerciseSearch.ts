import { supabase } from "@/integrations/supabase/client";
import type { ExerciseKind } from "@/lib/effort";
import { videoForm } from "@/lib/exerciseVideo";
import type { LibraryExercise } from "@/lib/exercises";
import { guessMuscles, isMuscle, normalizeName } from "@/lib/muscles";
import { unwrap } from "@/lib/query";
import { newExercise, toForm, type BlockData, type ExerciseForm, type SetsForm } from "@/lib/workoutForm";

/** Proposti per ogni nuovo esercizio di forza della scheda; si cambiano dall'editor. */
export type Defaults = Pick<SetsForm, "sets" | "reps" | "rest" | "rpe">;
export const DEFAULTS: Defaults = { sets: "3", reps: "8-10", rest: "90s", rpe: "" };

/* ---------- Preferiti ---------- */

export const favoritesKey = (userId?: string) => ["exercise-favorites", userId];
export const fetchFavorites = async () =>
  unwrap(await supabase.from("exercise_favorites").select("name").order("name")).map((r) => r.name);
export const addFavorite = async (name: string) =>
  unwrap(await supabase.from("exercise_favorites").insert({ name: name.trim() }));
/** `names` sono i nomi come furono salvati. */
export const removeFavorites = async (names: string[]) =>
  unwrap(await supabase.from("exercise_favorites").delete().in("name", names));

/* ---------- Usati di recente ---------- */

type SourcePlan = { athlete_id: string; blocks: BlockData[] };
/** Schede da cui ricavare gli ultimi valori: quelle scritte da chi sta usando l'editor, dalla più recente. */
export async function fetchRecentPlans(userId: string): Promise<SourcePlan[]> {
  return unwrap(
    await supabase
      .from("workout_plans")
      .select(
        "athlete_id, blocks:workout_blocks(title, notes, exercises:workout_exercises(exercise_name, kind, sets, reps, load_kg, distance_m, duration_s, rest, rest_seconds, rpe, notes, muscle, secondary_muscles, continues, position))",
      )
      .eq("created_by", userId)
      .order("updated_at", { ascending: false })
      .order("position", { referencedTable: "workout_blocks.workout_exercises" })
      .limit(20),
  );
}
export const recentKey = (userId?: string) => ["recent-exercises", userId];

/**
 * L'ultima prescrizione di ogni esercizio, per nome. Prima quelle dello stesso atleta. Note e
 * tecniche restano fuori: erano per quella scheda. Il carico vale solo per sé stessi.
 */
export function recentExercises(plans: SourcePlan[], athleteId: string | null, withLoad: boolean): Map<string, ExerciseForm> {
  const out = new Map<string, ExerciseForm>();
  const sameFirst = [...plans].sort((a, b) => Number(b.athlete_id === athleteId) - Number(a.athlete_id === athleteId));
  for (const plan of sameFirst)
    for (const b of toForm(plan.blocks))
      for (const e of b.exercises) {
        const key = normalizeName(e.exercise_name);
        if (!key || out.has(key)) continue;
        const keepLoad = withLoad && plan.athlete_id === athleteId;
        out.set(key, {
          ...e,
          notes: "",
          groups: e.groups.map((g) => ({ ...g, id: undefined, load: keepLoad ? g.load : "", techniques: [], techniqueNote: "" })),
        });
      }
  return out;
}

/** "3 x 8-10", "6 x 400 m": quanto basta per riconoscere l'ultima volta. */
export const shortSets = (e: ExerciseForm) =>
  e.groups
    .map((g) => {
      const effort = e.kind === "load" ? g.reps.trim() : [g.distance.trim(), g.duration.trim()].filter(Boolean).join(" in ");
      return effort ? (g.sets && g.sets !== "1" ? `${g.sets} x ${effort}` : effort) : g.sets && `${g.sets} serie`;
    })
    .filter(Boolean)
    .join(" + ");

/* ---------- Ricerca ---------- */

// L'attrezzo non è un dato della libreria: si riconosce dal nome, con i suoi sinonimi.
const EQUIPMENT: [RegExp, string][] = [
  [/bilanciere|squat$|stacco|military|\bpanca (piana|presa)|front squat|french press/, "bilanciere"],
  [/manubr|hammer|alzate|alternat/, "manubri"],
  [/\bcav[io]\b|pulley|face pull|push ?down/, "cavi cavo"],
  [/lat machine|chest press|leg (press|extension|curl)|macchina|pressa|hack/, "macchina"],
  [/leg press/, "pressa"],
  [/kettlebell|swing/, "kettlebell ghiria"],
  [/trazion|dip|piegament|push ?up|plank|crunch|russian twist|leg raise|glute bridge|burpee/, "corpo libero"],
  [/tapis|cyclette|vogatore/, "macchina"],
  [/elastic/, "elastico elastici"],
];
export const equipmentOf = (name: string) => {
  const n = normalizeName(name);
  return EQUIPMENT.filter(([re]) => re.test(n)).map(([, words]) => words).join(" ");
};

export type Option = {
  key: string;
  name: string;
  /** Gruppo della libreria o muscolo riconosciuto. */
  group: string | null;
  library?: LibraryExercise;
  recent?: ExerciseForm;
  favorite: boolean;
};

/** Libreria, esercizi già usati e preferiti in un elenco solo, senza doppioni. */
export function buildIndex(library: LibraryExercise[], recents: Map<string, ExerciseForm>, favorites: string[]): Option[] {
  const starred = new Set(favorites.map(normalizeName));
  const index = new Map<string, Option>();
  const add = (name: string, over: Partial<Option>) => {
    const key = normalizeName(name);
    if (!key) return;
    const known = index.get(key);
    if (known) Object.assign(known, over);
    else index.set(key, { key, name, group: guessMuscles(name)?.primary ?? null, favorite: starred.has(key), ...over });
  };
  // I recenti per primi: senza ricerca restano nell'ordine d'uso.
  for (const e of recents.values()) add(e.exercise_name, { recent: e });
  for (const e of library) add(e.name, { library: e, group: e.group });
  for (const name of favorites) add(name, {});
  return [...index.values()];
}

/** Cerca per nome, gruppo muscolare e attrezzo. Senza testo: preferiti e recenti. */
export function searchExercises(index: Option[], query: string, limit = 8): Option[] {
  const q = normalizeName(query);
  const bonus = (o: Option) => (o.favorite ? 0.5 : 0) + (o.recent ? 0.25 : 0);
  if (!q) return index.filter((o) => o.favorite || o.recent).sort((a, b) => Number(b.favorite) - Number(a.favorite)).slice(0, limit);
  const words = q.split(" ");
  const rank = (o: Option) => {
    if (o.key === q) return 0;
    if (o.key.startsWith(q)) return 1;
    if (words.every((w) => o.key.split(" ").some((part) => part.startsWith(w)))) return 2;
    if (words.every((w) => o.key.includes(w))) return 3;
    const all = `${o.key} ${normalizeName(o.group ?? "")} ${equipmentOf(o.name)}`;
    return words.every((w) => all.includes(w)) ? 4 : null;
  };
  return index
    .map((o) => ({ o, r: rank(o) }))
    .filter((x): x is { o: Option; r: number } => x.r !== null)
    .sort((a, b) => a.r - bonus(a.o) - (b.r - bonus(b.o)))
    .slice(0, limit)
    .map((x) => x.o);
}

/* ---------- Da esercizio scelto a riga della scheda ---------- */

/** Si tengono per un tempo: la durata si misura, le ripetizioni no. */
const HOLD = /plank|wall sit|hollow|isometri/;

function kindOfLibrary(e: LibraryExercise): ExerciseKind | null {
  if (e.preset) return e.preset.kind;
  if (e.group === "Cardio" || HOLD.test(normalizeName(e.name))) return "time";
  return e.group === "Sport" ? null : "load";
}

/**
 * Riga pronta per la scheda. Valgono, nell'ordine: ultima volta, valori dello sport, proposti
 * della scheda. Il tipo viene dall'esercizio, o dallo sport se il nome è scritto a mano.
 */
export function exerciseFrom(
  { name, library, recent }: Pick<Option, "name" | "library" | "recent">,
  { defaults, defaultKind }: { defaults: Defaults; defaultKind: ExerciseKind },
): ExerciseForm {
  const kind = recent?.kind ?? (library ? kindOfLibrary(library) : null) ?? defaultKind;
  const group = library?.group;
  const base = newExercise(kind, name.trim(), {
    // Il gruppo scelto in libreria vale più del nome, se i due non coincidono.
    muscle: isMuscle(group) && guessMuscles(name)?.primary !== group ? group : null,
    sets:
      library?.preset?.sets ??
      (kind === "load" ? defaults : HOLD.test(normalizeName(name)) ? { sets: defaults.sets, duration: "0:30", rest: "60s" } : {}),
  });
  return {
    ...base,
    fresh: true,
    ...videoForm(library ?? {}),
    ...(recent && {
      muscle: recent.muscle ?? base.muscle,
      secondary: recent.muscle ? recent.secondary : base.secondary,
      groups: recent.groups.map((g) => ({ ...g, id: undefined, key: crypto.randomUUID() })),
    }),
  };
}

/**
 * Un altro esercizio sulla stessa riga. Gli id restano: li usano le serie registrate. Se i valori
 * li ha già scritti qualcuno restano anche quelli, altrimenti arrivano con l'esercizio.
 */
export function replaceExercise(row: ExerciseForm, picked: ExerciseForm): ExerciseForm {
  if (normalizeName(row.exercise_name) === normalizeName(picked.exercise_name) && !row.fresh) return row;
  const { muscle, secondary, videoUrl, videoPath, exercise_name, kind } = picked;
  const named = { ...row, muscle, secondary, videoUrl, videoPath, exercise_name, kind };
  return row.fresh ? { ...named, groups: picked.groups } : named;
}
