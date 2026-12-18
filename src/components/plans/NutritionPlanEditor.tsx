import { useState } from "react";
import { MealPlanBuilder, type MealPlanBuilderProps } from "@/components/nutrition/MealPlanBuilder";
import { DraftGate } from "@/components/plans/DraftGate";
import { useAuth } from "@/hooks/useAuth";
import { isMealPlanState } from "@/lib/editorState";
import { daysPayload, type PlanDay } from "@/lib/nutrition";
import { nutritionTemplatesKey, saveNutritionTemplate, type NutritionTemplate } from "@/lib/nutritionTemplates";
import { visibilityNote } from "@/lib/planForm";
import { daysOf, plansKey, planTarget, saveNutritionPlan, type NutritionPlan } from "@/lib/plans";

/** Contenuto da cui partire, già copiato con reuseDays: un modello o un altro piano. */
export type MealPlanSource = { title: string; description: string | null; days: PlanDay[] };

/** Piano alimentare di un atleta: nuovo, da modificare (`plan`) o a partire da altro (`from`). Lo scrive solo il nutrizionista. */
export function NutritionPlanEditor({ athleteId, plan, from, onClose }: {
  athleteId: string;
  plan?: NutritionPlan;
  from?: MealPlanSource;
  onClose: () => void;
}) {
  const [initial] = useState(() => (plan ? { ...plan, days: daysOf(plan) } : from && { ...from, start_date: null, end_date: null }));
  return (
    <WithDraft
      title={plan ? "Modifica piano alimentare" : from ? "Nuovo piano da modello" : "Nuovo piano alimentare"}
      description={visibilityNote(false, plan?.status)}
      scope={plan ? `dieta:${plan.id}` : `dieta-nuova:${athleteId}`}
      source={plan}
      queryKey={plansKey("nutrition_plans", athleteId)}
      initial={initial}
      athleteId={athleteId}
      status={plan?.status ?? "draft"}
      save={({ days, ...values }) => saveNutritionPlan(athleteId, { id: plan?.id ?? null, ...values, ...planTarget(days), days: daysPayload(days) })}
      onClose={onClose}
    />
  );
}

export function NutritionTemplateEditor({ template, onClose }: { template?: NutritionTemplate; onClose: () => void }) {
  const { user } = useAuth();
  return (
    <WithDraft
      title={template ? "Modifica modello" : "Nuovo modello"}
      description="Lo vedi solo tu. I piani già assegnati non cambiano quando modifichi il modello."
      scope={`modello-dieta:${template?.id ?? "nuovo"}`}
      source={template}
      queryKey={nutritionTemplatesKey(user?.id)}
      initial={template && { ...template, start_date: null, end_date: null }}
      save={async ({ title, description, days }) => {
        await saveNutritionTemplate(template?.id ?? null, { title, description, days });
        return null;
      }}
      onClose={onClose}
    />
  );
}

type Props = Omit<MealPlanBuilderProps, "storageKey" | "base" | "restored"> & {
  scope: string;
  /** La versione salvata, se c'è. */
  source?: NutritionPlan | NutritionTemplate;
};

function WithDraft({ scope, source, ...props }: Props) {
  return (
    <DraftGate
      scope={scope}
      saved={!!source}
      source={source}
      valid={isMealPlanState}
      describe={(s) => [s.header.title, s.days.length === 1 ? "1 giornata" : `${s.days.length} giornate`]}
      onClose={props.onClose}
    >
      {(draft) => <MealPlanBuilder {...props} {...draft} />}
    </DraftGate>
  );
}
