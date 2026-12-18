import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { normalizeName } from "@/lib/muscles";
import { toNutrients, type Ingredient, type Nutrients, type PlanItem } from "@/lib/nutrition";
import { fetchAll, unwrap } from "@/lib/query";

export const foodsKey = (userId?: string) => ["foods", userId];

export type Portion = { label: string; grams: number };
export type Food = {
  id: string;
  name: string;
  category: string | null;
  swap_group: string | null;
  per_100: Nutrients;
  portions: Portion[];
  /** Creato dal nutrizionista, quindi modificabile. */
  own: boolean;
  /** Nome normalizzato, per la ricerca. */
  key: string;
};

/** Catalogo comune e alimenti propri: sono poche centinaia, la ricerca avviene tutta nel browser. */
export async function fetchFoods(): Promise<Food[]> {
  const rows = await fetchAll((a, b) =>
    supabase
      .from("foods")
      .select("id, created_by, name, category, swap_group, kcal, protein_g, carbs_g, fat_g, fiber_g, micros, portions")
      .order("name")
      .order("id")
      .range(a, b),
  );
  return rows.map(({ id, created_by, name, category, swap_group, portions, micros, ...macros }) => ({
    id, name, category, swap_group,
    per_100: toNutrients({ ...(micros as object), ...macros }),
    portions: portions as unknown as Portion[],
    own: created_by !== null,
    key: normalizeName(name),
  }));
}

/** Cerca per nome e poi per categoria. A parità, prima gli alimenti propri e i nomi più corti. */
export function searchFoods<T extends Pick<Food, "key" | "name" | "category" | "own">>(foods: T[], query: string, limit = 12): T[] {
  const q = normalizeName(query);
  if (!q) return [];
  const words = q.split(" ");
  const rank = (f: T) => {
    if (f.key === q) return 0;
    if (f.key.startsWith(q)) return 1;
    const parts = f.key.split(/[ ,'()]+/);
    if (words.every((w) => parts.some((p) => p.startsWith(w)))) return 2;
    if (words.every((w) => f.key.includes(w))) return 3;
    const all = `${f.key} ${normalizeName(f.category ?? "")}`;
    return words.every((w) => all.includes(w)) ? 4 : null;
  };
  return foods
    .map((f) => ({ f, r: rank(f) }))
    .filter((x): x is { f: T; r: number } => x.r !== null)
    .sort((a, b) => a.r - b.r || Number(b.f.own) - Number(a.f.own) || a.f.name.length - b.f.name.length)
    .slice(0, limit)
    .map((x) => x.f);
}

/** "pollo 150" o "riso 80g": nome e grammi insieme, per compilare senza lasciare la tastiera. */
export function splitGrams(text: string): { name: string; grams: number | null } {
  const found = /^(.*\S)\s+(\d{1,4}(?:[.,]\d+)?)\s*(?:g|gr|grammi)?$/i.exec(text.trim());
  const grams = found ? Number(found[2].replace(",", ".")) : 0;
  return grams > 0 ? { name: found![1], grams } : { name: text.trim(), grams: null };
}

export const FOOD_CATEGORIES = [
  "Cereali", "Pane e forno", "Tuberi", "Legumi", "Carne", "Salumi", "Pesce", "Uova", "Latte e yogurt", "Formaggi", "Verdura", "Frutta",
  "Frutta secca e semi", "Condimenti e grassi", "Dolci e zuccheri", "Integratori", "Bevande",
];
/** Gli alimenti dello stesso gruppo si possono sostituire tra loro. */
export const SWAP_GROUPS = [
  "carboidrati", "proteine", "proteine vegetali", "latte e yogurt", "formaggi", "verdura", "frutta", "grassi", "dolci", "bevande",
];

export type FoodValues = {
  name: string;
  category: string | null;
  swap_group: string | null;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number | null;
  micros: Nutrients;
  portions: Portion[];
};

/** Errore più comune nel copiare un'etichetta: i macro di 100 g non possono superare 100 g. */
export function foodError(v: FoodValues): string | null {
  if (!v.name.trim()) return "Scrivi il nome dell'alimento.";
  const parts = [v.protein_g, v.carbs_g, v.fat_g, v.fiber_g ?? 0];
  if (![v.kcal, ...parts].every((n) => Number.isFinite(n) && n >= 0)) return "Calorie e macro sono obbligatori e non possono essere negativi.";
  if (v.kcal > 950) return "Le calorie per 100 g non possono superare 950.";
  if (parts.reduce((a, b) => a + b, 0) > 101) return "Proteine, carboidrati, grassi e fibre superano i 100 g: controlla l'etichetta.";
  return null;
}

export async function saveFood(id: string | null, { micros, portions, ...values }: FoodValues) {
  const table = supabase.from("foods");
  const row = { ...values, name: values.name.trim(), micros: micros as Json, portions: portions as unknown as Json };
  const rows = unwrap(id ? await table.update(row).eq("id", id).select("id") : await table.insert(row).select("id"));
  if (!rows.length) throw new Error("Alimento non trovato o non modificabile.");
  return rows[0].id;
}

export async function deleteFood(id: string) {
  const rows = unwrap(await supabase.from("foods").delete().eq("id", id).select("id"));
  if (!rows.length) throw new Error("Alimento non trovato.");
}

export const ingredientFrom = (f: Food, grams: number): Ingredient => ({
  food_id: f.id, name: f.name, category: f.category, grams, per_100: f.per_100,
});

export const itemFromFood = (f: Food, grams: number, portion_label: string | null = null): PlanItem => ({
  id: crypto.randomUUID(), food_id: f.id, recipe_id: null, name: f.name, category: f.category, swap_group: f.swap_group,
  grams, portion_label, per_100: f.per_100, ingredients: null, swap_basis: null, free_swap: false, notes: null, swaps: [],
});
