import { DraftGate } from "@/components/plans/DraftGate";
import { PlanBuilder, type PlanBuilderProps } from "@/components/plans/PlanBuilder";
import { useAuth } from "@/hooks/useAuth";
import { isEditorState, settled } from "@/lib/editorState";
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

type Props = Omit<PlanBuilderProps, "storageKey" | "base" | "restored"> & { scope: string; saved: boolean };

function WithDraft({ scope, saved, ...props }: Props) {
  return (
    <DraftGate
      scope={scope}
      saved={saved}
      source={props.initial}
      valid={isEditorState}
      describe={(s) => [s.header.title, countExercises(s.blocks.reduce((n, b) => n + b.exercises.length, 0))]}
      onClose={props.onClose}
    >
      {({ restored, ...draft }) => <PlanBuilder {...props} {...draft} restored={restored && settled(restored)} />}
    </DraftGate>
  );
}
