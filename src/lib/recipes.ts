import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { count } from "@/lib/numbers";
import { recipePer100, scale, toIngredients, totalGrams, type Ingredient, type PlanItem } from "@/lib/nutrition";
import { unwrap } from "@/lib/query";

export const recipesKey = (userId?: string) => ["recipes", userId];

/** Ricette del nutrizionista connesso: le policy non ne restituiscono altre. */
export async function fetchRecipes() {
  const rows = unwrap(
    await supabase.from("recipes").select("id, title, instructions, servings, prep_min, ingredients").order("updated_at", { ascending: false }),
  );
  return rows.map((r) => ({ ...r, ingredients: toIngredients(r.ingredients) ?? [] }));
}
export type Recipe = Awaited<ReturnType<typeof fetchRecipes>>[number];
export type RecipeValues = Omit<Recipe, "id">;

export function recipeError(r: RecipeValues): string | null {
  if (!r.title.trim()) return "Scrivi il nome della ricetta.";
  if (!r.ingredients.length) return "Aggiungi almeno un ingrediente.";
  if (!(r.servings > 0 && r.servings <= 100)) return "Le porzioni devono essere tra 1 e 100.";
  if (r.prep_min !== null && !(Number.isInteger(r.prep_min) && r.prep_min >= 1 && r.prep_min <= 1440)) return "Il tempo deve essere tra 1 e 1440 minuti.";
  const wrong = r.ingredients.find((i) => !(i.grams >= 1 && i.grams <= 20000));
  if (wrong) return `Indica i grammi di "${wrong.name}".`;
  // Oltre, la porzione non entrerebbe in un piano.
  return servingGrams(r) > 5000 ? "Una porzione non può superare 5 kg: controlla grammi e porzioni." : null;
}

export async function saveRecipe(id: string | null, { ingredients, ...values }: RecipeValues) {
  const table = supabase.from("recipes");
  const row = { ...values, title: values.title.trim(), ingredients: ingredients as unknown as Json };
  const rows = unwrap(id ? await table.update(row).eq("id", id).select("id") : await table.insert(row).select("id"));
  if (!rows.length) throw new Error("Ricetta non trovata.");
}

export async function deleteRecipe(id: string) {
  const rows = unwrap(await supabase.from("recipes").delete().eq("id", id).select("id"));
  if (!rows.length) throw new Error("Ricetta non trovata.");
}

export const servingGrams = (r: Pick<Recipe, "ingredients" | "servings">) => totalGrams(r.ingredients) / r.servings;

export const perServing = (r: Pick<Recipe, "ingredients" | "servings">) => scale(recipePer100(r.ingredients), servingGrams(r));

const portionLabel = (servings: number) => count(servings, "porzione", "porzioni");

/** Porzioni da proporre nel piano. */
export const recipePortions = (r: Recipe) =>
  [0.5, 1, 1.5, 2].map((n) => ({ label: portionLabel(n), grams: Math.round(servingGrams(r) * n * 10) / 10 }));

/** Quante porzioni indica un numero scritto nella ricerca: "lasagne 2" sono porzioni, "lasagne 350" grammi. */
export const recipeAmount = (r: Recipe, n: number | null): { grams: number; label: string | null } => {
  const servings = n === null ? 1 : n < 20 ? n : null;
  return servings === null
    ? { grams: n!, label: null }
    : { grams: Math.round(servingGrams(r) * servings * 10) / 10, label: portionLabel(servings) };
};

/** Ricetta come voce del piano. È copiata: cambiarla dopo non tocca il piano. */
export function itemFromRecipe(r: Recipe, amount: number | null = null): PlanItem {
  const { grams, label } = recipeAmount(r, amount);
  return {
    id: crypto.randomUUID(), food_id: null, recipe_id: r.id, name: r.title, category: "Ricette", swap_group: null,
    grams, portion_label: label, per_100: recipePer100(r.ingredients), ingredients: r.ingredients.map((i) => ({ ...i })),
    swap_basis: "kcal", free_swap: false, notes: r.instructions, swaps: [],
  };
}
