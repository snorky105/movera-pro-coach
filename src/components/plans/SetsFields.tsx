import { useId } from "react";
import { Field } from "@/components/plans/PlanFields";
import { TechniqueFields } from "@/components/plans/TechniqueFields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDistance, formatDuration, parseDistance, parseDuration, tidy, type ExerciseKind } from "@/lib/effort";
import { REST_MAX, tidyRest } from "@/lib/restText";
import { KIND_FIELDS, type EffortField, type Issue, type IssueField, type SetsForm } from "@/lib/workoutForm";

type Props = {
  kind: ExerciseKind;
  value: SetsForm;
  withLoad: boolean;
  /** Errori di questo gruppo di serie. */
  issues: Issue[];
  onChange: (patch: Partial<SetsForm>) => void;
};

const errorOf = (issues: Issue[], field: IssueField) => issues.find((i) => i.field === field)?.text;

function Inline({ label, value, onChange, error, className, unit, ...input }: {
  label: string;
  error?: string;
  unit?: string;
  onChange: (value: string) => void;
} & Omit<React.ComponentProps<typeof Input>, "onChange">) {
  const id = useId();
  return (
    <span className="inline-flex items-center gap-1.5">
      <Input
        {...input}
        className={`px-2 text-center aria-[invalid=true]:border-destructive ${className}`}
        aria-label={label}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? id : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {unit && <span className="text-sm text-muted-foreground" aria-hidden="true">{unit}</span>}
      {error && <span id={id} className="sr-only">{error}</span>}
    </span>
  );
}

/** La prescrizione in una riga: serie x ripetizioni, oppure distanza e durata. */
export function SetsInline({ kind, value: g, withLoad, issues, onChange }: Props) {
  const fields: Record<EffortField, React.ReactNode> = {
    reps: (
      <Inline key="reps" label="Ripetizioni" className="w-20" placeholder="8-10" unit="rip." value={g.reps} onChange={(reps) => onChange({ reps })} />
    ),
    load: (
      <Inline
        key="load" label="Carico (kg)" className="w-16" unit="kg" inputMode="decimal" error={errorOf(issues, "load")}
        value={g.load} onChange={(load) => onChange({ load })}
      />
    ),
    distance: (
      <Inline
        key="distance" label="Distanza" className="w-24" placeholder="400 m" error={errorOf(issues, "distance")}
        value={g.distance}
        onChange={(distance) => onChange({ distance })}
        onBlur={() => onChange({ distance: tidy(g.distance, parseDistance(g.distance), formatDistance) })}
      />
    ),
    duration: (
      <Inline
        key="duration" label="Durata (min:sec)" className="w-20" placeholder="1:30" unit="min" error={errorOf(issues, "duration")}
        value={g.duration}
        onChange={(duration) => onChange({ duration })}
        onBlur={() => onChange({ duration: tidy(g.duration, parseDuration(g.duration), formatDuration) })}
      />
    ),
  };
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
      <Inline
        label={kind === "load" ? "Serie" : "Ripetute"} className="w-12" unit="x" inputMode="numeric" error={errorOf(issues, "sets")}
        value={g.sets} onChange={(sets) => onChange({ sets })}
      />
      {KIND_FIELDS[kind].filter((f) => f !== "load" || withLoad).map((f) => fields[f])}
    </div>
  );
}

/** Ciò che non serve sempre: recupero, RPE e tecniche di un gruppo di serie. */
export function SetsDetails({ value: g, issues, onChange }: Omit<Props, "kind" | "withLoad">) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 max-w-md">
        <Field
          label="Recupero"
          placeholder="90s, 2' o 60-90s"
          maxLength={REST_MAX}
          error={errorOf(issues, "rest")}
          value={g.rest}
          onChange={(rest) => onChange({ rest })}
          onBlur={() => onChange({ rest: tidyRest(g.rest) })}
        />
        <Field
          label="RPE"
          placeholder="1-10"
          title="Sforzo percepito: 10 è il massimo, 8 lascia circa due ripetizioni di margine"
          inputMode="decimal"
          error={errorOf(issues, "rpe")}
          value={g.rpe}
          onChange={(rpe) => onChange({ rpe })}
        />
      </div>
      <TechniqueFields techniques={g.techniques} techniqueNote={g.techniqueNote} onChange={onChange} />
    </>
  );
}

/** Il coach non scrive più i carichi: quelli di prima restano, finché non li toglie. */
export const PastLoad = ({ value: g, onChange }: Pick<Props, "value" | "onChange">) => (
  <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
    Carico indicato in passato: {g.load.replace(".", ",")} kg. Ora lo sceglie l'atleta.
    <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => onChange({ load: "" })}>Togli</Button>
  </p>
);
