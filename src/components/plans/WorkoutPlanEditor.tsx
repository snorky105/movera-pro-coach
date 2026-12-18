import { useState } from "react";
import { PlanBuilder, type PlanBuilderProps } from "@/components/plans/PlanBuilder";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import { formatDate } from "@/lib/dates";
import { draftKey, readDraft, removeDraft } from "@/lib/drafts";
import { isEditorState, settled, type EditorState } from "@/lib/editorState";
import { visibilityNote } from "@/lib/planForm";
import { plansKey, saveWorkoutPlan, type WorkoutPlan } from "@/lib/plans";
import { saveTemplate, templatesKey, type WorkoutTemplate } from "@/lib/templates";
import { copyBlocks, countExercises, type BlockData } from "@/lib/workoutForm";

/** Contenuto da cui partire: un modello o un'altra scheda. */
export type PlanSource = { title: string; description: string | null; sport: string | null; blocks: BlockData[] };

/** Scheda di un atleta: nuova, da modificare (`plan`) o nuova a partire da altro (`from`). */
export function WorkoutPlanEditor({ athleteId, plan, from, onClose }: {
  athleteId: string;
  plan?: WorkoutPlan;
  from?: PlanSource;
  onClose: () => void;
}) {
  const own = useAuth().user?.id === athleteId;
  return (
    <WithDraft
      title={plan ? "Modifica scheda" : from ? "Nuova scheda da modello" : "Nuova scheda"}
      description={visibilityNote(own, plan?.status)}
      scope={plan ? `scheda:${plan.id}` : `scheda-nuova:${athleteId}`}
      saved={!!plan}
      queryKey={plansKey("workout_plans", athleteId)}
      initial={plan ?? (from && { ...from, start_date: null, end_date: null, blocks: copyBlocks(from.blocks) })}
      own={own}
      athleteId={athleteId}
      status={plan?.status ?? "draft"}
      save={(values) => saveWorkoutPlan(athleteId, { id: plan?.id ?? null, ...values })}
      onClose={onClose}
    />
  );
}

export function TemplateEditor({ template, onClose }: { template?: WorkoutTemplate; onClose: () => void }) {
  const { user } = useAuth();
  return (
    <WithDraft
      title={template ? "Modifica modello" : "Nuovo modello"}
      description="Lo vedi solo tu. Le schede già assegnate non cambiano quando modifichi il modello."
      scope={`modello:${template?.id ?? "nuovo"}`}
      saved={!!template}
      queryKey={templatesKey(user?.id)}
      initial={template && { ...template, start_date: null, end_date: null }}
      save={async ({ title, description, sport, blocks }) => {
        await saveTemplate(template?.id ?? null, { title, description, sport, blocks: blocks as unknown as BlockData[] });
        return null;
      }}
      onClose={onClose}
    />
  );
}

type Props = Omit<PlanBuilderProps, "storageKey" | "base" | "restored"> & {
  /** Riconosce la bozza sul dispositivo. */
  scope: string;
  /** Esiste già una versione salvata. */
  saved: boolean;
};

/** Se c'è una bozza non salvata chiede prima se riprenderla: nessuna delle due versioni si perde per sbaglio. */
function WithDraft({ scope, saved, ...props }: Props) {
  const storageKey = draftKey(useAuth().user?.id ?? "", scope);
  const [base] = useState(() => JSON.stringify(props.initial ?? null));
  const [found, setFound] = useState(() => readDraft(storageKey, isEditorState));
  const [restored, setRestored] = useState<EditorState>();
  if (!found) return <PlanBuilder {...props} storageKey={storageKey} base={base} restored={restored} />;

  const { state, at } = found;
  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Hai una bozza non salvata</DialogTitle>
          <DialogDescription>
            "{state.header.title.trim() || "Senza titolo"}", {countExercises(state.blocks.reduce((n, b) => n + b.exercises.length, 0))},
            del {formatDate(new Date(at).toISOString(), "d MMM, HH:mm")}.
            {saved && found.base !== base && " Nel frattempo la versione salvata è cambiata: se riprendi la bozza e salvi, la sostituisci."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            variant="outline"
            onClick={() => {
              removeDraft(storageKey);
              setFound(null);
            }}
          >
            {saved ? "Scarta e apri quella salvata" : "Scarta e ricomincia"}
          </Button>
          <Button
            onClick={() => {
              setRestored(settled(state));
              setFound(null);
            }}
          >
            Riprendi la bozza
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
