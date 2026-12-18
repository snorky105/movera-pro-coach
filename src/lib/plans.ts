import { supabase } from "@/integrations/supabase/client";
import type { Enums, Json } from "@/integrations/supabase/types";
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
        "id, title, description, status, owner, sport, start_date, end_date, blocks:workout_blocks(id, position, title, notes, exercises:workout_exercises(id, position, exercise_name, kind, sets, reps, load_kg, distance_m, duration_s, rest, rest_seconds, rpe, techniques, technique_note, continues, video_url, video_path, notes, muscle, secondary_muscles))",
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

export async function fetchNutritionPlans(athleteId: string) {
  const plans = unwrap(
    await supabase
      .from("nutrition_plans")
      .select(
        "id, title, description, status, owner, start_date, end_date, kcal_target, protein_g, carbs_g, fat_g, meals:nutrition_meals(id, position, day_of_week, meal_type, name, description, notes, kcal, protein_g, carbs_g, fat_g)",
      )
      .eq("athlete_id", athleteId)
      .order("updated_at", { ascending: false }),
  );
  return plans.map((p) => ({ ...p, meals: [...p.meals].sort(byPosition) }));
}
export type NutritionPlan = Awaited<ReturnType<typeof fetchNutritionPlans>>[number];

export async function saveWorkoutPlan(athleteId: string, plan: Json) {
  return unwrap(await supabase.rpc("save_workout_plan", { _athlete_id: athleteId, _plan: plan }));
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
