import { useState } from "react";
import { ArrowDown, ArrowUp, BookOpen, Plus, Trash2 } from "lucide-react";
import { ExercisePickerDialog } from "@/components/ExercisePickerDialog";
import { Field, PlanFields } from "@/components/plans/PlanFields";
import { PlanEditorDialog } from "@/components/plans/PlanEditorDialog";
import { PlanSportSelect } from "@/components/plans/PlanSportSelect";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { parseNumber, rangeError, toInput } from "@/lib/numbers";
import { headerError, headerOf, headerPayload } from "@/lib/planForm";
import { saveWorkoutPlan, type WorkoutPlan } from "@/lib/plans";

type ExerciseForm = {
  key: string;
  /** Assente finché non è salvato. Gli id vanno conservati: i carichi registrati li usano. */
  id?: string;
  exercise_name: string;
  sets: string;
  reps: string;
  load_kg: string;
  rest_seconds: string;
  rpe: string;
  notes: string;
};
type BlockForm = { key: string; id?: string; title: string; notes: string; exercises: ExerciseForm[] };

const newExercise = (exercise_name = ""): ExerciseForm => ({
  key: crypto.randomUUID(),
  exercise_name,
  sets: "3",
  reps: "",
  load_kg: "",
  rest_seconds: "",
  rpe: "",
  notes: "",
});
const newBlock = (n: number): BlockForm => ({
  key: crypto.randomUUID(),
  title: `Giorno ${n}`,
  notes: "",
  exercises: [],
});

const toForm = (plan?: WorkoutPlan): BlockForm[] =>
  plan?.blocks.map((b) => ({
    key: b.id,
    id: b.id,
    title: b.title,
    notes: b.notes ?? "",
    exercises: b.exercises.map((e) => ({
      key: e.id,
      id: e.id,
      exercise_name: e.exercise_name,
      sets: toInput(e.sets),
      reps: e.reps ?? "",
      load_kg: toInput(e.load_kg),
      rest_seconds: toInput(e.rest_seconds),
      rpe: toInput(e.rpe),
      notes: e.notes ?? "",
    })),
  })) ?? [newBlock(1)];

const move = <T,>(list: T[], from: number, to: number) => {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

export function WorkoutPlanEditor({ athleteId, plan, onClose }: {
  athleteId: string;
  plan?: WorkoutPlan;
  onClose: () => void;
}) {
  const [header, setHeader] = useState(() => headerOf(plan));
  const [sport, setSport] = useState(plan?.sport ?? null);
  const [blocks, setBlocks] = useState(() => toForm(plan));

  const patchBlock = (key: string, patch: (b: BlockForm) => Partial<BlockForm>) =>
    setBlocks((prev) => prev.map((b) => (b.key === key ? { ...b, ...patch(b) } : b)));
  const patchExercise = (blockKey: string, key: string, patch: Partial<ExerciseForm>) =>
    patchBlock(blockKey, (b) => ({ exercises: b.exercises.map((e) => (e.key === key ? { ...e, ...patch } : e)) }));

  const build = () => {
    const problem = headerError(header);
    if (problem) return { error: problem };
    const out = [];
    for (const b of blocks) {
      if (!b.title.trim()) return { error: "Ogni blocco deve avere un titolo." };
      const exercises = [];
      for (const e of b.exercises) {
        const name = e.exercise_name.trim();
        if (!name) return { error: `${b.title}: c'è un esercizio senza nome.` };
        const n = {
          sets: parseNumber(e.sets),
          load_kg: parseNumber(e.load_kg),
          rest_seconds: parseNumber(e.rest_seconds),
          rpe: parseNumber(e.rpe),
        };
        const invalid = rangeError([
          [n.sets, { label: `${name}, serie`, min: 1, max: 50, integer: true }],
          [n.load_kg, { label: `${name}, carico`, min: 0, max: 9999 }],
          [n.rest_seconds, { label: `${name}, recupero`, min: 0, max: 3600, integer: true }],
          [n.rpe, { label: `${name}, RPE`, min: 1, max: 10 }],
        ]);
        if (invalid) return { error: invalid };
        exercises.push({
          id: e.id ?? null,
          exercise_name: name,
          ...n,
          reps: e.reps.trim() || null,
          notes: e.notes.trim() || null,
        });
      }
      out.push({ id: b.id ?? null, title: b.title.trim(), notes: b.notes.trim() || null, exercises });
    }
    return { plan: { id: plan?.id ?? null, ...headerPayload(header), sport, blocks: out } };
  };

  return (
    <PlanEditorDialog
      title={plan ? "Modifica scheda" : "Nuova scheda"}
      table="workout_plans"
      athleteId={athleteId}
      status={plan?.status}
      build={build}
      save={saveWorkoutPlan}
      onClose={onClose}
    >
      <PlanFields value={header} onChange={setHeader} />
      <PlanSportSelect value={sport} onChange={setSport} />
      {blocks.map((b, bi) => (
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
          <Field label="Note del blocco" value={b.notes} onChange={(notes) => patchBlock(b.key, () => ({ notes }))} />

          {b.exercises.map((e, ei) => {
            const set = (patch: Partial<ExerciseForm>) => patchExercise(b.key, e.key, patch);
            const reorder = (to: number) => patchBlock(b.key, (x) => ({ exercises: move(x.exercises, ei, to) }));
            return (
              <div key={e.key} className="border-t border-border/60 pt-4 space-y-3">
                <div className="flex items-end gap-2">
                  <Field
                    className="flex-1"
                    label={`Esercizio ${ei + 1}`}
                    value={e.exercise_name}
                    onChange={(exercise_name) => set({ exercise_name })}
                  />
                  <IconButton label="Sposta esercizio su" disabled={ei === 0} onClick={() => reorder(ei - 1)}>
                    <ArrowUp className="h-4 w-4" />
                  </IconButton>
                  <IconButton
                    label="Sposta esercizio giù"
                    disabled={ei === b.exercises.length - 1}
                    onClick={() => reorder(ei + 1)}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </IconButton>
                  <IconButton
                    label="Elimina esercizio"
                    onClick={() => patchBlock(b.key, (x) => ({ exercises: x.exercises.filter((y) => y.key !== e.key) }))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <Field label="Serie" inputMode="numeric" value={e.sets} onChange={(sets) => set({ sets })} />
                  <Field label="Ripetizioni" placeholder="8-10" value={e.reps} onChange={(reps) => set({ reps })} />
                  <Field label="Carico (kg)" inputMode="decimal" value={e.load_kg} onChange={(load_kg) => set({ load_kg })} />
                  <Field
                    label="Recupero (sec)"
                    inputMode="numeric"
                    value={e.rest_seconds}
                    onChange={(rest_seconds) => set({ rest_seconds })}
                  />
                  <Field label="RPE" inputMode="decimal" value={e.rpe} onChange={(rpe) => set({ rpe })} />
                </div>
                <Field label="Note" value={e.notes} onChange={(notes) => set({ notes })} />
              </div>
            );
          })}

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => patchBlock(b.key, (x) => ({ exercises: [...x.exercises, newExercise()] }))}
            >
              <Plus className="h-4 w-4" /> Esercizio
            </Button>
            <ExercisePickerDialog
              trigger={
                <Button type="button" size="sm" variant="outline" className="gap-1.5">
                  <BookOpen className="h-4 w-4" /> Dalla libreria
                </Button>
              }
              onPick={(picked) =>
                patchBlock(b.key, (x) => ({ exercises: [...x.exercises, ...picked.map((p) => newExercise(p.name))] }))
              }
            />
          </div>
        </Card>
      ))}
      <Button
        type="button"
        variant="outline"
        className="gap-1.5"
        onClick={() => setBlocks((p) => [...p, newBlock(p.length + 1)])}
      >
        <Plus className="h-4 w-4" /> Aggiungi blocco
      </Button>
    </PlanEditorDialog>
  );
}

function IconButton({ label, ...props }: { label: string } & React.ComponentProps<typeof Button>) {
  return <Button type="button" variant="ghost" size="icon" aria-label={label} title={label} {...props} />;
}
