import { LibraryPage } from "@/components/LibraryPage";
import { PlanDayView } from "@/components/nutrition/PlanDayView";
import { AssignTemplateDialog } from "@/components/plans/AssignTemplateDialog";
import { NutritionTemplateEditor } from "@/components/plans/NutritionPlanEditor";
import { useAuth } from "@/hooks/useAuth";
import { useNutritionTemplates } from "@/hooks/useNutritionTemplates";
import { nutrientText } from "@/lib/macros";
import { dayTotals } from "@/lib/nutrition";
import { assignNutritionTemplate, deleteNutritionTemplate, nutritionTemplatesKey } from "@/lib/nutritionTemplates";

/** Area nutrizionista: piani riutilizzabili, privati, da assegnare a uno o più atleti. */
export default function ModelliPiano() {
  const { user } = useAuth();
  return (
    <LibraryPage
      title="Modelli di piano"
      description="Prepara un piano una volta sola e assegnalo a tutti gli atleti che vuoi."
      newLabel="Nuovo modello"
      empty={'Nessun modello. Creane uno, oppure usa "Salva come modello" sul piano di un atleta.'}
      query={useNutritionTemplates()}
      nameOf={(t) => t.title}
      subtitle={(t) => t.description}
      summary={(t) => t.days.map((d) => `${d.name}: ${nutrientText(dayTotals(d).values) || "senza calorie"}`).join(" · ")}
      content={(t) => <div className="space-y-6">{t.days.map((d) => <PlanDayView key={d.id} day={d} />)}</div>}
      remove={{
        fn: deleteNutritionTemplate, queryKey: nutritionTemplatesKey(user?.id), title: "Eliminare il modello?", done: "Modello eliminato",
        warning: "I piani già assegnati restano agli atleti.",
      }}
      editor={(t, close) => <NutritionTemplateEditor template={t} onClose={close} />}
      assign={(t, close) => (
        <AssignTemplateDialog table="nutrition_plans" title={t.title} assign={(id, options) => assignNutritionTemplate(t, id, options)} onClose={close} />
      )}
    />
  );
}
