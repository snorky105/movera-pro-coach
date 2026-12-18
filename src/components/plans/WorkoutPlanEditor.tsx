import { useState } from "react";
import { ArrowDown, ArrowUp, BookOpen, Plus, Trash2 } from "lucide-react";
import { ExercisePickerDialog } from "@/components/ExercisePickerDialog";
import { ExerciseEditor, IconButton } from "@/components/plans/ExerciseEditor";
import { PlanEditorDialog } from "@/components/plans/PlanEditorDialog";
import { Field, PlanFields } from "@/components/plans/PlanFields";
import { PlanSportSelect } from "@/components/plans/PlanSportSelect";
import { VolumeSummary } from "@/components/plans/VolumeSummary";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { useSports } from "@/hooks/useSports";
import type { Json } from "@/integrations/supabase/types";
import type { LibraryExercise } from "@/lib/exercises";
import { guessMuscles, isMuscle } from "@/lib/muscles";
import { headerError, headerOf, headerPayload, visibilityNote } from "@/lib/planForm";
import { plansKey, saveWorkoutPlan, type WorkoutPlan } from "@/lib/plans";
import { saveTemplate, templatesKey, type WorkoutTemplate } from "@/lib/templates";
import { formatMinutes, sessionMinutes } from "@/lib/training";
import {
  applyToDay,
  blockErrors,
  blockTips,
  buildBlocks,
  copyBlocks,
  draftExercises,
  newBlock,
  newExercise,
  toForm,
  type BlockData,
  type BlockForm,
  type ExerciseForm,
} from "@/lib/workoutForm";

const move = <T,>(list: T[], from: number, to: number) => {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

/** Scheda di un atleta: nuova, da modificare (`plan`) o nuova a partire da un modello (`from`). */
export function WorkoutPlanEditor({ athleteId, plan, from, onClose }: {
  athleteId: string;
  plan?: WorkoutPlan;
  from?: WorkoutTemplate;
  onClose: () => void;
}) {
  const own = useAuth().user?.id === athleteId;
  return (
    <WorkoutEditor
      title={plan ? "Modifica scheda" : from ? "Nuova scheda da modello" : "Nuova scheda"}
      description={visibilityNote(own, plan?.status)}
      queryKey={plansKey("workout_plans", athleteId)}
      initial={plan ?? (from && { ...from, start_date: null, end_date: null, blocks: copyBlocks(from.blocks) })}
      dates
      withLoad={own}
      save={(values) => saveWorkoutPlan(athleteId, { id: plan?.id ?? null, ...values })}
      onClose={onClose}
    />
  );
}

export function TemplateEditor({ template, onClose }: { template?: WorkoutTemplate; onClose: () => void }) {
  const { user } = useAuth();
  return (
    <WorkoutEditor
      title={template ? "Modifica modello" : "Nuovo modello"}
      description="Lo vedi solo tu. Le schede già assegnate non cambiano quando modifichi il modello."
      queryKey={templatesKey(user?.id)}
      initial={template && { ...template, start_date: null, end_date: null }}
      save={({ title, description, sport, blocks }) =>
        saveTemplate(template?.id ?? null, { title, description, sport, blocks: blocks as unknown as BlockData[] })
      }
      onClose={onClose}
    />
  );
}

type Values = ReturnType<typeof headerPayload> & { sport: string | null; blocks: Json };
type EditorProps = {
  title: string;
  description: string;
  queryKey: unknown[];
  initial?: Parameters<typeof headerOf>[0] & { sport: string | null; blocks: BlockData[] };
  dates?: boolean;
  withLoad?: boolean;
  save: (values: Values) => Promise<unknown>;
  onClose: () => void;
};

function WorkoutEditor({ title, description, queryKey, initial, dates = false, withLoad = false, save, onClose }: EditorProps) {
  const [header, setHeader] = useState(() => headerOf(initial));
  const [sport, setSport] = useState(initial?.sport ?? null);
  const [blocks, setBlocks] = useState(() => toForm(initial?.blocks));
  const defaultKind = useSports().kindOf(sport);

  const patchBlock = (key: string, patch: (b: BlockForm) => Partial<BlockForm>) =>
    setBlocks((prev) => prev.map((b) => (b.key === key ? { ...b, ...patch(b) } : b)));
  const patchExercise = (blockKey: string, key: string, patch: Partial<ExerciseForm>) =>
    patchBlock(blockKey, (b) => ({ exercises: b.exercises.map((e) => (e.key === key ? { ...e, ...patch } : e)) }));
  const addExercises = (blockKey: string, added: ExerciseForm[]) =>
    patchBlock(blockKey, (b) => ({ exercises: [...b.exercises, ...added] }));
  // Il gruppo scelto in libreria vale più del nome, se i due non coincidono.
  const fromLibrary = ({ name, group, preset, video_url, video_path }: LibraryExercise) =>
    newExercise(preset?.kind ?? defaultKind, name, {
      muscle: isMuscle(group) && guessMuscles(name)?.primary !== group ? group : null,
      sets: preset?.sets,
      video: { video_url, video_path },
    });
  const issues = [...blockErrors(blocks), ...blockTips(blocks)];
  const drafts = blocks.map((b) => ({ exercises: draftExercises(b) }));

  const build = (): { error?: string; value?: Values } => {
    const problem = headerError(header);
    if (problem) return { error: problem };
    const built = buildBlocks(blocks);
    return built.error ? { error: built.error } : { value: { ...headerPayload(header), sport, blocks: built.blocks } };
  };

  return (
    <PlanEditorDialog
      title={title}
      description={description}
      queryKey={queryKey}
      build={build}
      save={save}
      onClose={onClose}
    >
      <PlanFields value={header} onChange={setHeader} dates={dates} />
      <PlanSportSelect value={sport} onChange={setSport} />
      {blocks.map((b, bi) => {
        const minutes = sessionMinutes(drafts[bi].exercises);
        return (
        <Card key={b.key} className="p-4 border-border/60 space-y-4">
          <div className="flex items-end gap-2">
            <Field
              className="flex-1"
              label="Blocco"
              value={b.title}
              onChange={(title) => patchBlock(b.key, () => ({ title }))}
            />
            <IconButton label="Sposta blocco su" disabled={bi === 0} onClick={() => setBlocks((p) => move(p, bi, bi - 1))}>
              <ArrowUp className="h-4 w-4" />
            </IconButton>
            <IconButton
              label="Sposta blocco giù"
              disabled={bi === blocks.length - 1}
              onClick={() => setBlocks((p) => move(p, bi, bi + 1))}
            >
              <ArrowDown className="h-4 w-4" />
            </IconButton>
            <IconButton label="Elimina blocco" onClick={() => setBlocks((p) => p.filter((x) => x.key !== b.key))}>
              <Trash2 className="h-4 w-4" />
            </IconButton>
          </div>
          {minutes !== null && <p className="text-sm text-muted-foreground">Durata stimata: circa {formatMinutes(minutes)}</p>}
          <Field label="Note del blocco" value={b.notes} onChange={(notes) => patchBlock(b.key, () => ({ notes }))} />
          <ol className="divide-y divide-border/60">
          {b.exercises.map((e, ei) => (
            <ExerciseEditor
              key={e.key}
              exercise={e}
              index={ei}
              count={b.exercises.length}
              withLoad={withLoad}
              issues={issues.filter((i) => i.exercise === e.key)}
              onApplyToDay={() => patchBlock(b.key, (x) => ({ exercises: applyToDay(x.exercises, e) }))}
              onChange={(patch) => patchExercise(b.key, e.key, patch)}
              onMove={(to) => patchBlock(b.key, (x) => ({ exercises: move(x.exercises, ei, to) }))}
              onRemove={() => patchBlock(b.key, (x) => ({ exercises: x.exercises.filter((y) => y.key !== e.key) }))}
            />
          ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => addExercises(b.key, [newExercise(defaultKind)])}
            >
              <Plus className="h-4 w-4" /> Esercizio
            </Button>
            <ExercisePickerDialog
              sport={sport}
              trigger={
                <Button type="button" size="sm" variant="outline" className="gap-1.5">
                  <BookOpen className="h-4 w-4" /> Dalla libreria
                </Button>
              }
              onPick={(picked) => addExercises(b.key, picked.map(fromLibrary))}
            />
          </div>
        </Card>
        );
      })}
      <Button
        type="button"
        variant="outline"
        className="gap-1.5"
        onClick={() => setBlocks((p) => [...p, newBlock(p.length + 1)])}
      >
        <Plus className="h-4 w-4" /> Aggiungi blocco
      </Button>
      <VolumeSummary blocks={drafts} />
    </PlanEditorDialog>
  );
}
