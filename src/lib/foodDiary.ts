import { supabase } from "@/integrations/supabase/client";
import type { Macros } from "@/lib/macros";
import { MEAL_LABELS, type MealType } from "@/lib/plans";
import { fetchAll, unwrap } from "@/lib/query";

export const foodDiaryKey = (athleteId?: string) => ["food-diary", athleteId];

const MEAL_ORDER = Object.keys(MEAL_LABELS);

/** Voci dei giorni richiesti, nell'ordine dei pasti della giornata. */
export async function fetchFoodDiary(athleteId: string, from: string, to: string) {
  const rows = await fetchAll((a, b) =>
    supabase
      .from("food_diary_entries")
      .select("id, entry_date, meal_type, description, kcal, protein_g, carbs_g, fat_g")
      .eq("athlete_id", athleteId)
      .gte("entry_date", from)
      .lte("entry_date", to)
      .order("created_at")
      .order("id")
      .range(a, b),
  );
  return rows.sort((a, b) => MEAL_ORDER.indexOf(a.meal_type) - MEAL_ORDER.indexOf(b.meal_type));
}
export type FoodEntry = Awaited<ReturnType<typeof fetchFoodDiary>>[number];

export type FoodValues = Macros & { meal_type: MealType; description: string };

export async function saveFoodEntry(athleteId: string, day: string, id: string | null, values: FoodValues) {
  const table = supabase.from("food_diary_entries");
  const rows = unwrap(
    id
      ? await table.update(values).eq("id", id).select("id")
      : await table.insert({ ...values, athlete_id: athleteId, entry_date: day }).select("id"),
  );
  if (!rows.length) throw new Error("Pasto non trovato.");
}

export async function deleteFoodEntry(id: string) {
  const rows = unwrap(await supabase.from("food_diary_entries").delete().eq("id", id).select("id"));
  if (!rows.length) throw new Error("Pasto non trovato.");
}
