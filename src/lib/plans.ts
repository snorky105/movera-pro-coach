import { supabase } from "@/integrations/supabase/client";
import type { Enums, Json } from "@/integrations/supabase/types";
import { buildDays, copyMeal, newDay, newMeal, type PlanDay } from "@/lib/nutrition";
import { unwrap } from "@/lib/query";

export type PlanStatus = Enums<"plan_status">;
export type PlanOwner = Enums<"plan_owner">;
export type MealType = Enums<"meal_type">;
export type PlanTable = "workout_plans" | "nutrition_plans";

export const STATUS_LABELS: Record<PlanStatus, string> = {
  draft: "Bozza",
  active: "Attivo",
  archived: "Archiviato",
};

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: "Colazione",
  snack_am: "Spuntino mattina",
  lunch: "Pranzo",
  snack_pm: "Spuntino pomeriggio",
  dinner: "Cena",
  pre_workout: "Pre-workout",
  post_workout: "Post-workout",
  other: "Altro",
};

export const DAY_LABELS = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"];

export const plansKey = (table: PlanTable, athleteId?: string) => [table, athleteId];

/** Attivi in cima; per il resto resta l'ordine di arrivo (ultima modifica). */
export const activeFirst = <T extends { status: PlanStatus }>(plans: T[]): T[] =>
  [...plans].sort((a, b) => Number(b.status === "active") - Number(a.status === "active"));

const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;

export async function fetchWorkoutPlans(athleteId: string) {
  const plans = unwrap(
    await supabase
      .from("workout_plans")
      .select(
        "id, title, description, status, owner, created_by, sport, start_date, end_date, blocks:workout_blocks(id, position, title, notes, exercises:workout_exercises(id, position, exercise_name, kind, sets, reps, load_kg, distance_m, duration_s, rest, rest_seconds, rpe, techniques, technique_note, continues, video_url, video_path, notes, muscle, secondary_muscles))",
      )
      .eq("athlete_id", athleteId)
      .order("updated_at", { ascending: false }),
  );
  return plans.map((p) => ({
    ...p,
    blocks: [...p.blocks]
      .sort(byPosition)
      .map((b) => ({ ...b, exercises: [...b.exercises].sort(byPosition) })),
  }));
}
export type WorkoutPlan = Awaited<ReturnType<typeof fetchWorkoutPlans>>[number];
export type WorkoutExercise = WorkoutPlan["blocks"][number]["exercises"][number];

const TARGETS = "protein_g, carbs_g, fat_g";

/**
 * `days` sono le giornate strutturate; `meals` i pasti scritti con la versione precedente, che
 * hanno al più un giorno della settimana. Un piano ha le une o gli altri.
 */
export async function fetchNutritionPlans(athleteId: string) {
  const plans = unwrap(
    await supabase
      .from("nutrition_plans")
      .select(
        `id, title, description, status, owner, created_by, start_date, end_date, kcal_target, ${TARGETS},
         days:nutrition_days!nutrition_days_plan_fk(id, position, name, kind, weekdays, workout_block_id, kcal_target, ${TARGETS}, fiber_g, micro_targets),
         meals:nutrition_meals!nutrition_meals_plan_fk(id, day_id, alternative_to, position, day_of_week, meal_type, name, description, notes, is_flexible, time_of_day, kcal, ${TARGETS}, fiber_g,
           items:nutrition_meal_items!nutrition_meal_items_meal_fk(id, position, alternative_to, food_id, recipe_id, name, category, swap_group, grams, portion_label, per_100, ingredients, swap_basis, free_swap, notes))`,
      )
      .eq("athlete_id", athleteId)
      .order("updated_at", { ascending: false }),
  );
  return plans.map((p) => ({
    ...p,
    days: buildDays(p.days ?? [], p.meals.filter((m) => m.day_id)),
    meals: p.meals.filter((m) => !m.day_id).sort(byPosition),
  }));
}
export type NutritionPlan = Awaited<ReturnType<typeof fetchNutritionPlans>>[number];

/** Giornate di un piano qualsiasi: quelle vecchie si ricavano dal giorno della settimana dei pasti. */
export function daysOf(plan: Pick<NutritionPlan, "days" | "meals" | "kcal_target" | "protein_g" | "carbs_g" | "fat_g">): PlanDay[] {
  if (plan.days.length || !plan.meals.length) return plan.days;
  const { kcal_target, protein_g, carbs_g, fat_g } = plan;
  const day = (name: string, weekdays: number[], keep: (d: number | null) => boolean): PlanDay => ({
    ...newDay(name), weekdays, kcal_target, protein_g, carbs_g, fat_g,
    meals: plan.meals
      .filter((m) => keep(m.day_of_week))
      .map((m) =>
        copyMeal({
          ...newMeal(m.name, m.meal_type), description: m.description, notes: m.notes,
          kcal: m.kcal, protein_g: m.protein_g, carbs_g: m.carbs_g, fat_g: m.fat_g,
        }),
      ),
  });
  const own = [...new Set(plan.meals.map((m) => m.day_of_week))].filter((d) => d !== null).sort((a, b) => a - b);
  const rest = own.length < 7 ? [day("Ogni giorno", [], (d) => d === null)] : [];
  return [...rest, ...own.map((w) => day(DAY_LABELS[w - 1], [w], (d) => d === null || d === w))];
}

export async function saveWorkoutPlan(athleteId: string, plan: Json) {
  return unwrap(await supabase.rpc("save_workout_plan", { _athlete_id: athleteId, _plan: plan }));
}

/** L'obiettivo scritto sul piano serve a chi non conosce le giornate: vale solo se è uno per tutte. */
export function planTarget(days: PlanDay[]) {
  const { kcal_target, protein_g, carbs_g, fat_g } = days.length === 1 ? days[0] : newDay();
  return { kcal_target, protein_g, carbs_g, fat_g };
}

export async function saveNutritionPlan(athleteId: string, plan: Json) {
  return unwrap(await supabase.rpc("save_nutrition_plan", { _athlete_id: athleteId, _plan: plan }));
}

// L'RLS non dà errore su righe non modificabili: ne aggiorna zero. Va controllato.
const requireRow = (rows: unknown[]) => {
  if (!rows.length) throw new Error("Piano non trovato o non modificabile.");
};

export async function setPlanStatus(table: PlanTable, id: string, status: PlanStatus) {
  requireRow(unwrap(await supabase.from(table).update({ status }).eq("id", id).select("id")));
}

/** L'atleta archivia un piano lasciato attivo da un professionista che non lo segue più. */
export async function archiveFormerPlan(table: PlanTable, id: string) {
  const p_type = table === "workout_plans" ? "coaching" : "nutrition";
  unwrap(await supabase.rpc("archive_former_plan", { p_type, p_plan_id: id }));
}

export async function deleteDraft(table: PlanTable, id: string) {
  requireRow(unwrap(await supabase.from(table).delete().eq("id", id).eq("status", "draft").select("id")));
}
