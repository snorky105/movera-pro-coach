export type LibraryExercise = {
  id: string;
  name: string;
  group: MuscleGroup;
  custom?: boolean;
};

export const MUSCLE_GROUPS = [
  "Petto",
  "Schiena",
  "Spalle",
  "Bicipiti",
  "Tricipiti",
  "Gambe",
  "Glutei",
  "Core",
  "Cardio",
] as const;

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
  // Gambe
  { id: "d-gam-1", name: "Squat bilanciere", group: "Gambe" },
  { id: "d-gam-2", name: "Front squat", group: "Gambe" },
  { id: "d-gam-3", name: "Stacco rumeno", group: "Gambe" },
  { id: "d-gam-4", name: "Affondi camminati", group: "Gambe" },
  { id: "d-gam-5", name: "Leg press 45°", group: "Gambe" },
  { id: "d-gam-6", name: "Leg extension", group: "Gambe" },
  { id: "d-gam-7", name: "Leg curl", group: "Gambe" },
  { id: "d-gam-8", name: "Calf raise in piedi", group: "Gambe" },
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

const STORAGE_PREFIX = "movera.customExercises.v1";

const keyFor = (userId: string | null | undefined) =>
  `${STORAGE_PREFIX}.${userId ?? "anon"}`;

export function getCustomExercises(userId: string | null | undefined): LibraryExercise[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(keyFor(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LibraryExercise[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomExercises(userId: string | null | undefined, list: LibraryExercise[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(keyFor(userId), JSON.stringify(list));
}

export function getFullLibrary(userId: string | null | undefined): LibraryExercise[] {
  return [...defaultExerciseLibrary, ...getCustomExercises(userId)];
}
