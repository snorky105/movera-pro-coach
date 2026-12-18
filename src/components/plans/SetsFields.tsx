import { Field } from "@/components/plans/PlanFields";
import { TechniqueFields } from "@/components/plans/TechniqueFields";
import { Button } from "@/components/ui/button";
import { formatDistance, formatDuration, parseDistance, parseDuration, tidy, type ExerciseKind } from "@/lib/effort";
import { REST_MAX, tidyRest } from "@/lib/restText";
import { KIND_FIELDS, type EffortField, type SetsForm } from "@/lib/workoutForm";

type Props = { kind: ExerciseKind; value: SetsForm; withLoad: boolean; onChange: (patch: Partial<SetsForm>) => void };

/** Serie, ripetizioni, recupero e tecniche di un gruppo di serie uguali. */
export function SetsFields({ kind, value: g, withLoad, onChange }: Props) {
  const fields: Record<EffortField, React.ReactNode> = {
    reps: <Field key="reps" label="Ripetizioni" placeholder="8-10" value={g.reps} onChange={(reps) => onChange({ reps })} />,
    load: (
      <Field key="load" label="Carico (kg)" inputMode="decimal" value={g.load} onChange={(load) => onChange({ load })} />
    ),
    distance: (
      <Field
        key="distance"
        label="Distanza"
        placeholder="400 m o 10 km"
        value={g.distance}
        onChange={(distance) => onChange({ distance })}
        onBlur={() => onChange({ distance: tidy(g.distance, parseDistance(g.distance), formatDistance) })}
      />
    ),
    duration: (
      <Field
        key="duration"
        label="Durata (min:sec)"
        placeholder="1:30"
        value={g.duration}
        onChange={(duration) => onChange({ duration })}
        onBlur={() => onChange({ duration: tidy(g.duration, parseDuration(g.duration), formatDuration) })}
      />
    ),
  };
  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Field
          label={kind === "load" ? "Serie" : "Ripetute"}
          inputMode="numeric"
          value={g.sets}
          onChange={(sets) => onChange({ sets })}
        />
        {KIND_FIELDS[kind].filter((f) => f !== "load" || withLoad).map((f) => fields[f])}
        <Field
          label="Recupero"
          placeholder="90s, 2' o 60-90s"
          maxLength={REST_MAX}
          value={g.rest}
          onChange={(rest) => onChange({ rest })}
          onBlur={() => onChange({ rest: tidyRest(g.rest) })}
        />
        <Field label="RPE" inputMode="decimal" value={g.rpe} onChange={(rpe) => onChange({ rpe })} />
      </div>
      {!withLoad && g.load && (
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          Carico indicato in passato: {g.load.replace(".", ",")} kg. Ora lo sceglie l'atleta.
          <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => onChange({ load: "" })}>Togli</Button>
        </p>
      )}
      <TechniqueFields techniques={g.techniques} techniqueNote={g.techniqueNote} onChange={onChange} />
    </>
  );
}
