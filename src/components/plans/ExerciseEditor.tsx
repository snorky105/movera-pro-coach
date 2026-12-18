import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { MuscleFields } from "@/components/plans/MuscleFields";
import { Field } from "@/components/plans/PlanFields";
import { SetsFields } from "@/components/plans/SetsFields";
import { VideoFields } from "@/components/plans/VideoFields";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { KINDS, type ExerciseKind } from "@/lib/effort";
import { splitSets, type ExerciseForm, type SetsForm } from "@/lib/workoutForm";

type Props = {
  exercise: ExerciseForm;
  index: number;
  count: number;
  /** Il carico lo sceglie l'atleta: si indica solo nelle schede che scrive per sé. */
  withLoad: boolean;
  onChange: (patch: Partial<ExerciseForm>) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
};

export function ExerciseEditor({ exercise: e, index, count, withLoad, onChange, onMove, onRemove }: Props) {
  const { kind, groups } = e;
  const patchSets = (key: string, patch: Partial<SetsForm>) =>
    onChange({ groups: groups.map((g) => (g.key === key ? { ...g, ...patch } : g)) });
  const fieldsOf = (g: SetsForm) => <SetsFields kind={kind} value={g} withLoad={withLoad} onChange={(patch) => patchSets(g.key, patch)} />;

  return (
    <div className="border-t border-border/60 pt-4 space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <Field
          className="flex-1 min-w-40"
          label={`Esercizio ${index + 1}`}
          value={e.exercise_name}
          // Con un altro nome la scelta dei muscoli non vale più.
          onChange={(exercise_name) => onChange({ exercise_name, muscle: null, secondary: null })}
        />
        <div className="w-44 space-y-1.5">
          <span className="text-xs font-medium">Tipo</span>
          <Select value={kind} onValueChange={(v) => onChange({ kind: v as ExerciseKind })}>
            <SelectTrigger aria-label={`Tipo dell'esercizio ${index + 1}`}><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(KINDS).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex">
          <IconButton label="Sposta esercizio su" disabled={index === 0} onClick={() => onMove(index - 1)}>
            <ArrowUp className="h-4 w-4" />
          </IconButton>
          <IconButton label="Sposta esercizio giù" disabled={index === count - 1} onClick={() => onMove(index + 1)}>
            <ArrowDown className="h-4 w-4" />
          </IconButton>
          <IconButton label="Elimina esercizio" onClick={onRemove}>
            <Trash2 className="h-4 w-4" />
          </IconButton>
        </div>
      </div>
      {groups.length === 1 ? (
        fieldsOf(groups[0])
      ) : (
        groups.map((g, i) => (
          <fieldset key={g.key} className="rounded-md border border-border/60 px-3 pb-3 space-y-3">
            <legend className="px-1 text-sm font-medium">Gruppo di serie {i + 1}</legend>
            {fieldsOf(g)}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="gap-1.5 -ml-3"
              aria-label={`Elimina gruppo di serie ${i + 1}`}
              onClick={() => onChange({ groups: groups.filter((x) => x.key !== g.key) })}
            >
              <Trash2 className="h-4 w-4" /> Elimina gruppo
            </Button>
          </fieldset>
        ))
      )}
      <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => onChange({ groups: splitSets(e) })}>
        <Plus className="h-4 w-4" /> Serie con parametri diversi
      </Button>
      <VideoFields name={e.exercise_name.trim()} value={e} onChange={onChange} />
      <MuscleFields exercise={e} index={index} onChange={onChange} />
      <Field label="Note" value={e.notes} onChange={(notes) => onChange({ notes })} />
    </div>
  );
}

export function IconButton({ label, ...props }: { label: string } & React.ComponentProps<typeof Button>) {
  return <Button type="button" variant="ghost" size="icon" aria-label={label} title={label} {...props} />;
}
