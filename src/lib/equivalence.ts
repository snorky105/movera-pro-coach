import type { MacroKey, Nutrients, PlanItem } from "@/lib/nutrition";

const ENERGY: [MacroKey, number][] = [["carbs_g", 4], ["protein_g", 4], ["fat_g", 9]];

/** Oltre questo scarto di calorie il sostituto va segnalato. */
export const KCAL_WARNING = 0.15;
const MAX_GRAMS = 1500;

export const BASIS_LABELS: Record<MacroKey, string> = {
  kcal: "Calorie",
  carbs_g: "Carboidrati",
  protein_g: "Proteine",
  fat_g: "Grassi",
};

/** Il macro che dà più energia: i carboidrati per la pasta, le proteine per il pollo, i grassi per l'olio. */
export function mainNutrient(per100: Nutrients): MacroKey {
  let best: MacroKey = "kcal";
  let most = 0;
  for (const [key, kcal] of ENERGY) {
    const energy = (per100[key] ?? 0) * kcal;
    if (energy > most) [best, most] = [key, energy];
  }
  return best;
}

/** Grammature che si pesano davvero: a 5 g, o a 1 g per le piccole quantità come l'olio. */
export const roundGrams = (grams: number) => (grams < 20 ? Math.max(1, Math.round(grams)) : Math.round(grams / 5) * 5);

export type Equivalent = {
  grams: number;
  basis: MacroKey;
  /** Scarto di calorie rispetto all'originale: -0.09 = 9% in meno. null se le calorie non sono note. */
  kcalDelta: number | null;
  warning: boolean;
};

type Source = Pick<PlanItem, "per_100" | "grams" | "swap_basis">;

/**
 * Quantità del sostituto che pareggia il nutriente guida dell'originale.
 * null se non esiste una porzione sensata, es. pollo al posto della pasta a parità di carboidrati.
 */
export function equivalent(item: Source, per100: Nutrients): Equivalent | null {
  const basis = item.swap_basis ?? mainNutrient(item.per_100);
  const from = item.per_100[basis];
  const to = per100[basis];
  // Sotto 1 g ogni 100 il nutriente è una traccia: ne verrebbero porzioni assurde.
  if (!from || !to || (basis !== "kcal" && to < 1)) return null;
  const exact = (item.grams * from) / to;
  if (exact > MAX_GRAMS) return null;
  const grams = roundGrams(exact);
  const before = item.per_100.kcal && item.per_100.kcal * item.grams;
  const kcalDelta = before && per100.kcal !== undefined ? (per100.kcal * grams) / before - 1 : null;
  return { grams, basis, kcalDelta, warning: kcalDelta !== null && Math.abs(kcalDelta) > KCAL_WARNING };
}

type Candidate = { name: string; swap_group: string | null; per_100: Nutrients };

/** Sostituti dello stesso gruppo, dal più vicino per calorie. */
export function swapCandidates<T extends Candidate>(
  item: Source & Pick<PlanItem, "name" | "swap_group">,
  foods: T[],
): { food: T; match: Equivalent }[] {
  if (!item.swap_group) return [];
  const distance = (m: Equivalent) => (m.kcalDelta === null ? Infinity : Math.abs(m.kcalDelta));
  return foods
    .filter((f) => f.swap_group === item.swap_group && f.name !== item.name)
    .map((food) => ({ food, match: equivalent(item, food.per_100) }))
    .filter((x): x is { food: T; match: Equivalent } => x.match !== null)
    .sort((a, b) => distance(a.match) - distance(b.match));
}

/** Cambiata la quantità dell'originale, i sostituti seguono. Chi non ha un equivalente resta com'è. */
export const refreshSwaps = (item: PlanItem): PlanItem => ({
  ...item,
  swaps: item.swaps.map((s) => ({ ...s, grams: equivalent(item, s.per_100)?.grams ?? s.grams })),
});
