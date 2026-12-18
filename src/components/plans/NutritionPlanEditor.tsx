import { MealPlanBuilder } from "@/components/nutrition/MealPlanBuilder";
import { DraftGate } from "@/components/plans/DraftGate";
import { isMealPlanState } from "@/lib/editorState";
import type { NutritionPlan } from "@/lib/plans";

/** Piano alimentare di un atleta, nuovo o da modificare (`plan`). Lo scrive solo il nutrizionista. */
export function NutritionPlanEditor({ athleteId, plan, onClose }: {
  athleteId: string;
  plan?: NutritionPlan;
  onClose: () => void;
}) {
  return (
    <DraftGate
      scope={plan ? `dieta:${plan.id}` : `dieta-nuova:${athleteId}`}
      saved={!!plan}
      source={plan}
      valid={isMealPlanState}
      describe={(s) => [s.header.title, s.days.length === 1 ? "1 giornata" : `${s.days.length} giornate`]}
      onClose={onClose}
    >
      {(draft) => <MealPlanBuilder {...draft} athleteId={athleteId} plan={plan} onClose={onClose} />}
    </DraftGate>
  );
}
