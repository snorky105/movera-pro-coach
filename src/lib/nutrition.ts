import type { Enums, Json } from "@/integrations/supabase/types";
import { rangeError } from "@/lib/numbers";
import type { MealType } from "@/lib/plans";

/* ---------- Nutrienti ---------- */

export type MacroKey = "kcal" | "protein_g" | "carbs_g" | "fat_g";

export const MACRO_KEYS: MacroKey[] = ["kcal", "protein_g", "carbs_g", "fat_g"];

export const MICROS = {
  sugars_g: ["Zuccheri", "g"],
  saturated_g: ["Grassi saturi", "g"],
  sodium_mg: ["Sodio", "mg"],
  potassium_mg: ["Potassio", "mg"],
  calcium_mg: ["Calcio", "mg"],
  iron_mg: ["Ferro", "mg"],
  magnesium_mg: ["Magnesio", "mg"],
  zinc_mg: ["Zinco", "mg"],
  vitamin_a_ug: ["Vitamina A", "µg"],
  vitamin_c_mg: ["Vitamina C", "mg"],
  vitamin_d_ug: ["Vitamina D", "µg"],
  vitamin_b12_ug: ["Vitamina B12", "µg"],
  folate_ug: ["Folati", "µg"],
} as const;
export type MicroKey = keyof typeof MICROS;
export type NutrientKey = MacroKey | "fiber_g" | MicroKey;

const NUTRIENT_KEYS: NutrientKey[] = [...MACRO_KEYS, "fiber_g", ...(Object.keys(MICROS) as MicroKey[])];

/** Chiave assente = valore sconosciuto, che non è zero. */
export type Nutrients = Partial<Record<NutrientKey, number>>;

/** Dal jsonb del database: tiene solo i nutrienti noti all'app, con valori validi. */
export function toNutrients(value: unknown): Nutrients {
  const source = (value ?? {}) as Record<string, unknown>;
  const out: Nutrients = {};
  for (const key of NUTRIENT_KEYS) {
    const n = source[key];
    if (typeof n === "number" && Number.isFinite(n)) out[key] = n;
  }
  return out;
}

export function scale(per100: Nutrients, grams: number): Nutrients {
  const out: Nutrients = {};
  for (const key of NUTRIENT_KEYS) if (per100[key] !== undefined) out[key] = (per100[key]! * grams) / 100;
  return out;
}

/* ---------- Piano ---------- */

/** Ingrediente di una ricetta: grammi nell'intera ricetta. */
export type Ingredient = {
  food_id: string | null;
  name: string;
  category: string | null;
  grams: number;
  per_100: Nutrients;
};

/** Alimento o porzione di ricetta, con i valori copiati al momento dell'inserimento. */
export type PlanItem = {
  id: string;
  food_id: string | null;
  recipe_id: string | null;
  name: string;
  category: string | null;
  swap_group: string | null;
  grams: number;
  portion_label: string | null;
  per_100: Nutrients;
  ingredients: Ingredient[] | null;
  /** Nutriente da pareggiare nelle sostituzioni; null = automatico. */
  swap_basis: MacroKey | null;
  free_swap: boolean;
  notes: string | null;
  swaps: PlanItem[];
};

export type PlanMeal = {
  id: string;
  name: string;
  meal_type: MealType;
  time_of_day: string | null;
  description: string | null;
  notes: string | null;
  /** Solo un obiettivo di kcal e macro: gli alimenti li sceglie l'atleta. */
  is_flexible: boolean;
  /** Obiettivo di un pasto flessibile, o totali scritti a mano in un pasto senza alimenti. */
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  fiber_g: number | null;
  items: PlanItem[];
  alternatives: PlanMeal[];
};

export type DayKind = Enums<"nutrition_day_kind">;
export const DAY_KINDS: Record<DayKind, string> = {
  any: "Ogni giorno",
  training: "Allenamento (ON)",
  rest: "Riposo (OFF)",
};

export type Target = Record<"kcal_target" | "protein_g" | "carbs_g" | "fat_g" | "fiber_g", number | null>;

export type PlanDay = Target & {
  id: string;
  name: string;
  kind: DayKind;
  /** 1 = lunedì. Vuoto: la giornata si sceglie dal tipo. */
  weekdays: number[];
  workout_block_id: string | null;
  micro_targets: Nutrients;
  meals: PlanMeal[];
};

const newId = () => crypto.randomUUID();

export const newDay = (name = "Giornata", kind: DayKind = "any"): PlanDay => ({
  id: newId(), name, kind, weekdays: [], workout_block_id: null,
  kcal_target: null, protein_g: null, carbs_g: null, fat_g: null, fiber_g: null, micro_targets: {}, meals: [],
});

export const newMeal = (name: string, meal_type: MealType): PlanMeal => ({
  id: newId(), name, meal_type, time_of_day: null, description: null, notes: null, is_flexible: false,
  kcal: null, protein_g: null, carbs_g: null, fat_g: null, fiber_g: null, items: [], alternatives: [],
});

/* ---------- Copie: sempre con id nuovi, perché i vecchi appartengono all'originale ---------- */

export const copyItem = (i: PlanItem): PlanItem => ({ ...i, id: newId(), swaps: i.swaps.map(copyItem) });
export const copyMeal = (m: PlanMeal): PlanMeal => ({
  ...m, id: newId(), items: m.items.map(copyItem), alternatives: m.alternatives.map(copyMeal),
});
/** I giorni della settimana non si copiano: ognuno può avere una sola giornata. */
export const copyDay = (d: PlanDay, name = d.name): PlanDay => ({
  ...d, id: newId(), name, weekdays: [], meals: d.meals.map(copyMeal),
});

/* ---------- Totali ---------- */

export type Totals = {
  values: Nutrients;
  /** Nutrienti che almeno una voce non riporta: la somma è un minimo, non un totale. */
  partial: NutrientKey[];
};

export function sumNutrients(rows: Nutrients[]): Totals {
  const values: Nutrients = {};
  const partial: NutrientKey[] = [];
  for (const key of NUTRIENT_KEYS) {
    const known = rows.filter((r) => r[key] !== undefined);
    if (known.length) values[key] = known.reduce((sum, r) => sum + r[key]!, 0);
    if (known.length < rows.length) partial.push(key);
  }
  return { values, partial };
}

const combine = (parts: Totals[]): Totals => {
  const { values, partial } = sumNutrients(parts.map((p) => p.values));
  return { values, partial: NUTRIENT_KEYS.filter((k) => partial.includes(k) || parts.some((p) => p.partial.includes(k))) };
};

export const itemNutrients = (i: Pick<PlanItem, "per_100" | "grams">) => scale(i.per_100, i.grams);

/** Somma degli alimenti; per un pasto flessibile o scritto a mano, i valori indicati. */
export function mealTotals(meal: Pick<PlanMeal, "items" | "is_flexible" | MacroKey | "fiber_g">): Totals {
  if (!meal.is_flexible && meal.items.length) return sumNutrients(meal.items.map(itemNutrients));
  const own: Nutrients = {};
  for (const key of [...MACRO_KEYS, "fiber_g"] as const) if (meal[key] !== null) own[key] = meal[key]!;
  return sumNutrients([own]);
}

/** Le alternative non si sommano: si mangia un pasto o l'altro. Un pasto ancora vuoto non conta. */
export const dayTotals = (day: Pick<PlanDay, "meals">): Totals =>
  combine(day.meals.filter((m) => m.items.length || m.is_flexible || m.description || m.kcal !== null).map(mealTotals));

/** Media su giorni reali: una giornata che ricorre tre volte pesa tre volte. */
export function weekAverage(days: (Pick<PlanDay, "meals"> | null)[]): Totals {
  const found = days.filter((d) => d !== null);
  const total = combine(found.map(dayTotals));
  const values: Nutrients = {};
  for (const key of NUTRIENT_KEYS) if (total.values[key] !== undefined) values[key] = total.values[key]! / found.length;
  return { values, partial: total.partial };
}

/* ---------- Obiettivo e reale ---------- */

/** Entro questo scarto l'obiettivo è raggiunto. */
export const TOLERANCE = 0.05;

export type Progress = {
  actual: number;
  target: number;
  /** Negativo se si è superato l'obiettivo. */
  left: number;
  /** 1 = obiettivo esatto. */
  ratio: number;
  state: "under" | "ok" | "over";
};

export function progress(actual: number | undefined, target: number | null | undefined): Progress | null {
  if (!target) return null;
  const value = actual ?? 0;
  const ratio = value / target;
  return {
    actual: value, target, left: target - value, ratio,
    state: ratio < 1 - TOLERANCE ? "under" : ratio > 1 + TOLERANCE ? "over" : "ok",
  };
}

const KCAL_PER_G = { protein_g: 4, carbs_g: 4, fat_g: 9 } as const;

/** Quota di energia di ogni macro, da 0 a 1; null senza calorie da dividere. */
export function energySplit(n: Nutrients): Record<keyof typeof KCAL_PER_G, number> | null {
  const part = (k: keyof typeof KCAL_PER_G) => (n[k] ?? 0) * KCAL_PER_G[k];
  const total = part("protein_g") + part("carbs_g") + part("fat_g");
  if (!total) return null;
  return { protein_g: part("protein_g") / total, carbs_g: part("carbs_g") / total, fat_g: part("fat_g") / total };
}

/* ---------- Ricette ---------- */

export const totalGrams = (ingredients: Pick<Ingredient, "grams">[]) => ingredients.reduce((sum, i) => sum + i.grams, 0);

/**
 * Valori per 100 g di ricetta, sul peso degli ingredienti a crudo. Un nutriente che manca in un
 * ingrediente resta sconosciuto: una somma incompleta, una volta copiata nel piano, sembrerebbe esatta.
 */
export function recipePer100(ingredients: Ingredient[]): Nutrients {
  const grams = totalGrams(ingredients);
  if (!grams) return {};
  const { values, partial } = sumNutrients(ingredients.map(itemNutrients));
  const out: Nutrients = {};
  for (const key of NUTRIENT_KEYS)
    if (values[key] !== undefined && !partial.includes(key)) out[key] = (values[key]! * 100) / grams;
  return out;
}

/* ---------- Controlli e salvataggio ---------- */

/** Primo problema da correggere, o null. */
export function daysError(days: PlanDay[]): string | null {
  if (!days.length) return "Aggiungi almeno una giornata.";
  const taken = new Set<number>();
  for (const d of days) {
    const day = d.name.trim();
    if (!day) return "Ogni giornata deve avere un nome.";
    for (const w of d.weekdays) {
      if (taken.has(w)) return `${day}: un giorno della settimana può avere una sola giornata.`;
      taken.add(w);
    }
    const target = rangeError([
      [d.kcal_target, { label: `${day}, calorie`, min: 0, max: 20000, integer: true }],
      ...(["protein_g", "carbs_g", "fat_g", "fiber_g"] as const).map(
        (k): [number | null, { label: string; min: number; max: number }] => [d[k], { label: `${day}, obiettivi in grammi`, min: 0, max: 5000 }],
      ),
    ]);
    if (target) return target;
    for (const m of d.meals.flatMap((x) => [x, ...x.alternatives])) {
      const meal = m.name.trim();
      if (!meal) return `${day}: ogni pasto deve avere un nome.`;
      for (const i of m.items.flatMap((x) => [x, ...x.swaps]))
        if (!(i.grams > 0 && i.grams <= 5000)) return `${day}, ${meal}: indica i grammi di "${i.name}", tra 1 e 5000.`;
    }
  }
  return null;
}

const round1 = (n: number | undefined) => (n === undefined ? null : Math.round(n * 10) / 10);

function mealPayload(m: PlanMeal): PlanMeal {
  const { values } = mealTotals(m);
  return {
    ...m,
    name: m.name.trim(),
    // I totali servono a chi legge il piano senza ricalcolarlo, come il diario e le esportazioni.
    kcal: values.kcal === undefined ? null : Math.round(values.kcal),
    protein_g: round1(values.protein_g),
    carbs_g: round1(values.carbs_g),
    fat_g: round1(values.fat_g),
    fiber_g: round1(values.fiber_g),
    items: m.is_flexible ? [] : m.items,
    alternatives: m.alternatives.map(mealPayload),
  };
}

/** Giornate nella forma attesa da save_nutrition_plan. */
export const daysPayload = (days: PlanDay[]) =>
  days.map((d) => ({ ...d, name: d.name.trim(), meals: d.meals.map(mealPayload) })) as unknown as Json;

/* ---------- Lettura ---------- */

type Positioned = { position: number };
type ItemRow = Positioned & {
  id: string; alternative_to: string | null; food_id: string | null; recipe_id: string | null; name: string;
  category: string | null; swap_group: string | null; grams: number; portion_label: string | null; per_100: Json;
  ingredients: Json | null; swap_basis: string | null; free_swap: boolean; notes: string | null;
};
export type MealRow = Positioned & Omit<PlanMeal, "items" | "alternatives"> & {
  day_id: string | null; alternative_to: string | null; items: ItemRow[];
};
export type DayRow = Positioned & Omit<PlanDay, "meals" | "micro_targets"> & { micro_targets: Json };

const byPosition = (a: Positioned, b: Positioned) => a.position - b.position;

export const toIngredients = (value: Json | null): Ingredient[] | null =>
  Array.isArray(value)
    ? (value as unknown as Ingredient[]).map((i) => ({
        food_id: i.food_id ?? null, name: i.name, category: i.category ?? null, grams: i.grams, per_100: toNutrients(i.per_100),
      }))
    : null;

/** Dalle righe del database all'albero: giornate, pasti con alternative, voci con sostituti. */
export function buildDays(days: DayRow[], meals: MealRow[]): PlanDay[] {
  const toItem = (row: ItemRow, all: ItemRow[]): PlanItem => {
    const { position: _p, alternative_to: _a, ...i } = row;
    return {
      ...i,
      per_100: toNutrients(i.per_100),
      ingredients: toIngredients(i.ingredients),
      swap_basis: i.swap_basis as MacroKey | null,
      swaps: all.filter((x) => x.alternative_to === i.id).sort(byPosition).map((x) => toItem(x, all)),
    };
  };
  const toMeal = (row: MealRow): PlanMeal => {
    const { position: _p, alternative_to: _a, day_id: _d, items, ...m } = row;
    return {
      ...m,
      items: items.filter((i) => !i.alternative_to).sort(byPosition).map((i) => toItem(i, items)),
      alternatives: meals.filter((x) => x.alternative_to === m.id).sort(byPosition).map(toMeal),
    };
  };
  return [...days].sort(byPosition).map(({ position: _p, micro_targets, ...d }) => ({
    ...d,
    micro_targets: toNutrients(micro_targets),
    meals: meals.filter((m) => m.day_id === d.id && !m.alternative_to).sort(byPosition).map(toMeal),
  }));
}
