import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { MuscleFields } from "@/components/plans/MuscleFields";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  formatDistance,
  formatDuration,
  KINDS,
  paceToInput,
  parseDistance,
  parseDuration,
  parsePace,
  tidy,
  type ExerciseKind,
} from "@/lib/effort";
import { KIND_FIELDS, type EffortField, type ExerciseForm } from "@/lib/workoutForm";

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
  const { kind } = e;
  const fields: Record<EffortField, React.ReactNode> = {
    reps: <Field key="reps" label="Ripetizioni" placeholder="8-10" value={e.reps} onChange={(reps) => onChange({ reps })} />,
    load: (
      <Field key="load" label="Carico (kg)" inputMode="decimal" value={e.load} onChange={(load) => onChange({ load })} />
    ),
    distance: (
      <Field
        key="distance"
        label={KINDS[kind].distance}
        placeholder={kind === "run" || kind === "bike" ? "10 km o 400 m" : "100 m"}
        value={e.distance}
        onChange={(distance) => onChange({ distance })}
        onBlur={() => onChange({ distance: tidy(e.distance, parseDistance(e.distance, kind), (m) => formatDistance(m, kind)) })}
      />
    ),
    duration: (
      <Field
        key="duration"
        label="Durata (min:sec)"
        placeholder="1:30"
        value={e.duration}
        onChange={(duration) => onChange({ duration })}
        onBlur={() => onChange({ duration: tidy(e.duration, parseDuration(e.duration), formatDuration) })}
      />
    ),
    pace: (
      <Field
        key="pace"
        label={KINDS[kind].pace ?? "Ritmo"}
        placeholder={kind === "bike" ? "30" : kind === "swim" ? "1:45" : "5:00"}
        value={e.pace}
        onChange={(pace) => onChange({ pace })}
        onBlur={() => onChange({ pace: tidy(e.pace, parsePace(e.pace, kind), (p) => paceToInput(p, kind)) })}
      />
    ),
  };

  return (
    <div className="border-t border-border/60 pt-4 space-y-3">
      <div className="flex items-end gap-2">
        <Field
          className="flex-1"
          label={`Esercizio ${index + 1}`}
          value={e.exercise_name}
          // Con un altro nome la scelta dei muscoli non vale più.
          onChange={(exercise_name) => onChange({ exercise_name, muscle: null, secondary: null })}
        />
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
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="space-y-1.5">
          <span className="text-xs font-medium">Tipo</span>
          <Select
            value={kind}
            // Il ritmo cambia unità con il tipo: non si può tenere il testo scritto.
            onValueChange={(v) => onChange({ kind: v as ExerciseKind, pace: "" })}
          >
            <SelectTrigger aria-label={`Tipo dell'esercizio ${index + 1}`}><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(KINDS).map(([k, { label }]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Field
          label={kind === "load" ? "Serie" : "Ripetute"}
          inputMode="numeric"
          value={e.sets}
          onChange={(sets) => onChange({ sets })}
        />
        {KIND_FIELDS[kind].filter((f) => f !== "load" || withLoad).map((f) => fields[f])}
        <Field label="Recupero (sec)" inputMode="numeric" value={e.rest} onChange={(rest) => onChange({ rest })} />
        <Field label="RPE" inputMode="decimal" value={e.rpe} onChange={(rpe) => onChange({ rpe })} />
      </div>
      {!withLoad && e.load && (
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          Carico indicato in passato: {e.load.replace(".", ",")} kg. Ora lo sceglie l'atleta.
          <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => onChange({ load: "" })}>Togli</Button>
        </p>
      )}
      {(kind === "load" || kind === "time") && <MuscleFields exercise={e} index={index} onChange={onChange} />}
      <Field label="Note" value={e.notes} onChange={(notes) => onChange({ notes })} />
    </div>
  );
}

export function IconButton({ label, ...props }: { label: string } & React.ComponentProps<typeof Button>) {
  return <Button type="button" variant="ghost" size="icon" aria-label={label} title={label} {...props} />;
}
