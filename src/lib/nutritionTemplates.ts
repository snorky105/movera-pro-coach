import { supabase } from "@/integrations/supabase/client";
import { copyDay, daysPayload, fromPayload, type PlanDay } from "@/lib/nutrition";
import { planTarget, saveNutritionPlan, setPlanStatus } from "@/lib/plans";
import { unwrap } from "@/lib/query";
import type { AssignOptions, AssignOutcome } from "@/lib/templates";

export const nutritionTemplatesKey = (userId?: string) => ["nutrition-templates", userId];

/**
 * Giornate da riusare altrove: id nuovi, stessi giorni della settimana. L'allenamento collegato
 * resta solo per lo stesso atleta, perché il blocco appartiene alla sua scheda.
 */
export const reuseDays = (days: PlanDay[], sameAthlete = false): PlanDay[] =>
  days.map((d) => ({ ...copyDay(d), weekdays: d.weekdays, workout_block_id: sameAthlete ? d.workout_block_id : null }));

/** Modelli del nutrizionista connesso: le policy non ne restituiscono altri. */
export async function fetchNutritionTemplates() {
  const rows = unwrap(
    await supabase.from("nutrition_templates").select("id, title, description, days").order("updated_at", { ascending: false }),
  );
  // Il database garantisce solo che sia un elenco; la forma è quella scritta da saveNutritionTemplate.
  return rows.map((r) => ({ ...r, days: fromPayload(r.days) }));
}
export type NutritionTemplate = Awaited<ReturnType<typeof fetchNutritionTemplates>>[number];

export async function saveNutritionTemplate(id: string | null, { title, description, days }: Omit<NutritionTemplate, "id">) {
  const table = supabase.from("nutrition_templates");
  const values = { title: title.trim(), description, days: daysPayload(reuseDays(days)) };
  const rows = unwrap(id ? await table.update(values).eq("id", id).select("id") : await table.insert(values).select("id"));
  if (!rows.length) throw new Error("Modello non trovato.");
}

export async function deleteNutritionTemplate(id: string) {
  const rows = unwrap(await supabase.from("nutrition_templates").delete().eq("id", id).select("id"));
  if (!rows.length) throw new Error("Modello non trovato.");
}

/** Come assignTemplate per le schede. "draft": creato ma non attivato, quindi non va ripetuto. */
export async function assignNutritionTemplate(
  template: NutritionTemplate,
  athleteId: string,
  { activate, ...dates }: AssignOptions,
): Promise<AssignOutcome> {
  let planId: string;
  try {
    planId = await saveNutritionPlan(athleteId, {
      title: template.title, description: template.description, ...dates, ...planTarget(template.days), days: daysPayload(reuseDays(template.days)),
    });
  } catch {
    return "failed";
  }
  if (!activate) return "done";
  try {
    await setPlanStatus("nutrition_plans", planId, "active");
    return "done";
  } catch {
    return "draft";
  }
}
