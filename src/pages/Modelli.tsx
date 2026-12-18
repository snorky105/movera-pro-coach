import { LibraryPage } from "@/components/LibraryPage";
import { AssignTemplateDialog } from "@/components/plans/AssignTemplateDialog";
import { TemplateEditor } from "@/components/plans/WorkoutPlanEditor";
import { WorkoutPlanView } from "@/components/plans/WorkoutPlanView";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { useSports } from "@/hooks/useSports";
import { useTemplates } from "@/hooks/useTemplates";
import { groupExercises } from "@/lib/exerciseGroups";
import { count } from "@/lib/numbers";
import { assignTemplate, deleteTemplate, templatesKey } from "@/lib/templates";

/** Area coach: schede riutilizzabili, private, da assegnare a uno o più atleti. */
export default function Modelli() {
  const { user } = useAuth();
  const { nameOf } = useSports();
  return (
    <LibraryPage
      title="Modelli di scheda"
      description="Prepara una scheda una volta sola e assegnala a tutti gli atleti che vuoi."
      newLabel="Nuovo modello"
      empty={'Nessun modello. Creane uno, oppure usa "Salva come modello" sulla scheda di un atleta.'}
      query={useTemplates()}
      nameOf={(t) => t.title}
      subtitle={(t) => t.description}
      badge={(t) => t.sport && <Badge variant="secondary">{nameOf(t.sport)}</Badge>}
      summary={(t) =>
        `${count(t.blocks.length, "blocco", "blocchi")}, ${count(t.blocks.reduce((n, b) => n + groupExercises(b.exercises).length, 0), "esercizio", "esercizi")}`
      }
      content={(t) => <WorkoutPlanView plan={t} volume />}
      remove={{
        fn: deleteTemplate, queryKey: templatesKey(user?.id), title: "Eliminare il modello?", done: "Modello eliminato",
        warning: "Le schede già assegnate restano agli atleti.",
      }}
      editor={(t, close) => <TemplateEditor template={t} onClose={close} />}
      assign={(t, close) => <AssignTemplateDialog table="workout_plans" title={t.title} assign={(id, options) => assignTemplate(t, id, options)} onClose={close} />}
    />
  );
}
