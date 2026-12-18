import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { recipePer100, toIngredients, totalGrams, type Ingredient, type PlanItem } from "@/lib/nutrition";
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
  const wrong = r.ingredients.find((i) => !(i.grams > 0));
  return wrong ? `Indica i grammi di "${wrong.name}".` : null;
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

/** Porzioni di una ricetta come voce del piano. La ricetta è copiata: cambiarla dopo non tocca il piano. */
export function itemFromRecipe(r: Recipe, servings = 1): PlanItem {
  const ingredients: Ingredient[] = r.ingredients.map((i) => ({ ...i }));
  return {
    id: crypto.randomUUID(), food_id: null, recipe_id: r.id, name: r.title, category: "Ricette", swap_group: null,
    grams: Math.round(servingGrams(r) * servings * 10) / 10,
    portion_label: servings === 1 ? "1 porzione" : `${servings.toLocaleString("it-IT")} porzioni`,
    per_100: recipePer100(ingredients), ingredients, swap_basis: "kcal", free_swap: false, notes: r.instructions, swaps: [],
  };
}
