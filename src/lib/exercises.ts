import { supabase } from "@/integrations/supabase/client";
import { videoPayload, type VideoForm, type VideoRow } from "@/lib/exerciseVideo";
import { guessMuscles, MUSCLES } from "@/lib/muscles";
import type { Preset } from "@/lib/sports";

export type LibraryExercise = {
  id: string;
  name: string;
  /** "Gambe" resta solo per vecchi esercizi personali che il nome non permette di assegnare. */
  group: MuscleGroup | "Gambe" | "Sport";
  /** Serie, distanze e recuperi già compilati, per gli esercizi di uno sport. */
  preset?: Preset;
  custom?: boolean;
} & VideoRow;

export const MUSCLE_GROUPS = [...MUSCLES, "Cardio"] as const;
export const LIBRARY_GROUPS = [...MUSCLE_GROUPS, "Gambe"] as const;

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const defaultExerciseLibrary: LibraryExercise[] = [
  // Petto
  { id: "d-petto-1", name: "Panca piana bilanciere", group: "Petto" },
  { id: "d-petto-2", name: "Panca inclinata manubri", group: "Petto" },
  { id: "d-petto-3", name: "Croci ai cavi", group: "Petto" },
  { id: "d-petto-4", name: "Dip alle parallele", group: "Petto" },
  { id: "d-petto-5", name: "Chest press macchina", group: "Petto" },
  // Schiena
  { id: "d-sch-1", name: "Stacco da terra", group: "Schiena" },
  { id: "d-sch-2", name: "Trazioni alla sbarra", group: "Schiena" },
  { id: "d-sch-3", name: "Rematore bilanciere", group: "Schiena" },
  { id: "d-sch-4", name: "Lat machine presa larga", group: "Schiena" },
  { id: "d-sch-5", name: "Pulley basso", group: "Schiena" },
  // Spalle
  { id: "d-spa-1", name: "Military press bilanciere", group: "Spalle" },
  { id: "d-spa-2", name: "Lento avanti manubri", group: "Spalle" },
  { id: "d-spa-3", name: "Alzate laterali", group: "Spalle" },
  { id: "d-spa-4", name: "Alzate posteriori", group: "Spalle" },
  { id: "d-spa-5", name: "Face pull", group: "Spalle" },
  // Bicipiti
  { id: "d-bic-1", name: "Curl bilanciere", group: "Bicipiti" },
  { id: "d-bic-2", name: "Curl manubri alternati", group: "Bicipiti" },
  { id: "d-bic-3", name: "Hammer curl", group: "Bicipiti" },
  { id: "d-bic-4", name: "Curl panca Scott", group: "Bicipiti" },
  // Tricipiti
  { id: "d-tri-1", name: "Push down ai cavi", group: "Tricipiti" },
  { id: "d-tri-2", name: "French press", group: "Tricipiti" },
  { id: "d-tri-3", name: "Panca presa stretta", group: "Tricipiti" },
  { id: "d-tri-4", name: "Estensioni sopra la testa", group: "Tricipiti" },
  // Quadricipiti, femorali, polpacci
  { id: "d-gam-1", name: "Squat bilanciere", group: "Quadricipiti" },
  { id: "d-gam-2", name: "Front squat", group: "Quadricipiti" },
  { id: "d-gam-3", name: "Stacco rumeno", group: "Femorali" },
  { id: "d-gam-4", name: "Affondi camminati", group: "Quadricipiti" },
  { id: "d-gam-5", name: "Leg press 45°", group: "Quadricipiti" },
  { id: "d-gam-6", name: "Leg extension", group: "Quadricipiti" },
  { id: "d-gam-7", name: "Leg curl", group: "Femorali" },
  { id: "d-gam-8", name: "Calf raise in piedi", group: "Polpacci" },
  // Glutei
  { id: "d-glu-1", name: "Hip thrust bilanciere", group: "Glutei" },
  { id: "d-glu-2", name: "Glute bridge", group: "Glutei" },
  { id: "d-glu-3", name: "Abduzione ai cavi", group: "Glutei" },
  { id: "d-glu-4", name: "Bulgarian split squat", group: "Glutei" },
  // Core
  { id: "d-core-1", name: "Plank", group: "Core" },
  { id: "d-core-2", name: "Crunch a terra", group: "Core" },
  { id: "d-core-3", name: "Russian twist", group: "Core" },
  { id: "d-core-4", name: "Hanging leg raise", group: "Core" },
  // Cardio
  { id: "d-car-1", name: "Tapis roulant", group: "Cardio" },
  { id: "d-car-2", name: "Cyclette", group: "Cardio" },
  { id: "d-car-3", name: "Vogatore", group: "Cardio" },
  { id: "d-car-4", name: "Salto con la corda", group: "Cardio" },
];

function isMuscleGroup(v: string): v is MuscleGroup {
  return (MUSCLE_GROUPS as readonly string[]).includes(v);
}

const groupOf = (stored: string, name: string): LibraryExercise["group"] =>
  isMuscleGroup(stored) ? stored : (guessMuscles(name)?.primary ?? "Gambe");

/* ---------- In-memory cache ---------- */
const CACHE_TTL_MS = 5 * 60 * 1002; // 5 minuti

type CacheEntry = {
  data: LibraryExercise[];
  ts: number;
};

let cache: CacheEntry | null = null;

export function invalidateCustomExerciseCache() {
  cache = null;
}

function readCache(): LibraryExercise[] | null {
  if (!cache) return null;
  if (Date.now() - cache.ts > CACHE_TTL_MS) {
    cache = null;
    return null;
  }
  return cache.data;
}

function writeCache(data: LibraryExercise[]) {
  cache = { data, ts: Date.now() };
}

/* ---------- API ---------- */
const COLUMNS = "id, name, muscle_group, video_url, video_path";
type Row = { id: string; name: string; muscle_group: string } & VideoRow;
const toExercise = (r: Row): LibraryExercise => ({
  id: r.id,
  name: r.name,
  group: groupOf(r.muscle_group, r.name),
  video_url: r.video_url,
  video_path: r.video_path,
  custom: true,
});

export async function fetchCustomExercises(): Promise<LibraryExercise[]> {
  const cached = readCache();
  if (cached) return cached;

  const { data, error } = await supabase
    .from("custom_exercises")
    .select(COLUMNS)
    .order("created_at", { ascending: true });
  if (error) throw error;

  const mapped = (data ?? []).map(toExercise);
  writeCache(mapped);
  return mapped;
}

type Values = { name: string; group: MuscleGroup; video: VideoForm };
const toRow = ({ name, group, video }: Values) => ({ name, muscle_group: group, ...videoPayload(video) });

export async function addCustomExercise(userId: string, values: Values): Promise<LibraryExercise> {
  const { data, error } = await supabase
    .from("custom_exercises")
    .insert({ user_id: userId, ...toRow(values) })
    .select(COLUMNS)
    .single();
  if (error) throw error;
  const item = toExercise(data);
  // Aggiorna cache inline per evitare ricarica
  if (cache) {
    cache = { ...cache, data: [...cache.data, item] };
  }
  return item;
}

export async function updateCustomExercise(id: string, values: Values): Promise<LibraryExercise> {
  const { data, error } = await supabase
    .from("custom_exercises")
    .update(toRow(values))
    .eq("id", id)
    .select(COLUMNS)
    .single();
  if (error) throw error;
  // Invalida cache perché potrebbe esserci stale data
  invalidateCustomExerciseCache();
  return toExercise(data);
}

export async function deleteCustomExercise(id: string): Promise<void> {
  const { error } = await supabase.from("custom_exercises").delete().eq("id", id);
  if (error) throw error;
  // Rimuovi dalla cache inline
  if (cache) {
    const filtered = cache.data.filter((e) => e.id !== id);
    cache = { ...cache, data: filtered };
  }
}

export async function getFullLibrary(): Promise<LibraryExercise[]> {
  const custom = await fetchCustomExercises();
  return [...defaultExerciseLibrary, ...custom];
}
