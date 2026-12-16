import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { saveWorkoutPlan, setPlanStatus } from "@/lib/plans";
import { unwrap } from "@/lib/query";
import { copyBlocks, type BlockData } from "@/lib/workoutForm";

export const templatesKey = (userId?: string) => ["workout-templates", userId];

/** Modelli del coach connesso: le policy non ne restituiscono altri. */
export async function fetchTemplates() {
  const rows = unwrap(
    await supabase
      .from("workout_templates")
      .select("id, title, description, sport, blocks")
      .order("updated_at", { ascending: false }),
  );
  // Il database garantisce solo che sia un elenco; la forma è quella scritta da saveTemplate.
  return rows.map((r) => ({ ...r, blocks: r.blocks as unknown as BlockData[] }));
}
export type WorkoutTemplate = Awaited<ReturnType<typeof fetchTemplates>>[number];

type TemplateValues = { title: string; description: string | null; sport: string | null; blocks: BlockData[] };

export async function saveTemplate(id: string | null, { title, description, sport, blocks }: TemplateValues) {
  const values = { title, description, sport, blocks: copyBlocks(blocks) as unknown as Json };
  if (!id) {
    unwrap(await supabase.from("workout_templates").insert(values));
    return;
  }
  const rows = unwrap(await supabase.from("workout_templates").update(values).eq("id", id).select("id"));
  if (!rows.length) throw new Error("Modello non trovato.");
}

export async function deleteTemplate(id: string) {
  const rows = unwrap(await supabase.from("workout_templates").delete().eq("id", id).select("id"));
  if (!rows.length) throw new Error("Modello non trovato.");
}

export type AssignOptions = { start_date: string | null; end_date: string | null; activate: boolean };
export type AssignOutcome = "done" | "draft" | "failed";

/**
 * Crea per l'atleta una scheda copiata dal modello. "draft": creata ma non attivata,
 * quindi non va ripetuta, altrimenti l'atleta ne avrebbe due.
 */
export async function assignTemplate(
  template: WorkoutTemplate,
  athleteId: string,
  { activate, ...dates }: AssignOptions,
): Promise<AssignOutcome> {
  const { title, description, sport } = template;
  let planId: string;
  try {
    const blocks = copyBlocks(template.blocks) as unknown as Json;
    planId = await saveWorkoutPlan(athleteId, { title, description, sport, ...dates, blocks });
  } catch {
    return "failed";
  }
  if (!activate) return "done";
  try {
    await setPlanStatus("workout_plans", planId, "active");
    return "done";
  } catch {
    return "draft";
  }
}
