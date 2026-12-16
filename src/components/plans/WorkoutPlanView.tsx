import type { WorkoutExercise, WorkoutPlan } from "@/lib/plans";
import { formatNumber } from "@/lib/numbers";

function prescription(e: WorkoutExercise) {
  return [
    e.sets !== null && e.reps ? `${e.sets} x ${e.reps}` : e.sets !== null ? `${e.sets} serie` : e.reps,
    e.load_kg !== null && `${formatNumber(e.load_kg, 2)} kg`,
    e.rpe !== null && `RPE ${formatNumber(e.rpe)}`,
    e.rest_seconds !== null && `recupero ${e.rest_seconds}"`,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Contenuto della scheda in sola lettura. `renderExercise` aggiunge contenuti sotto ogni esercizio. */
export function WorkoutPlanView({ plan, renderExercise }: {
  plan: WorkoutPlan;
  renderExercise?: (exercise: WorkoutExercise) => React.ReactNode;
}) {
  if (!plan.blocks.length) return <p className="text-sm text-muted-foreground">Scheda senza blocchi.</p>;
  return (
    <div className="space-y-6">
      {plan.blocks.map((b) => (
        <section key={b.id}>
          <h4 className="font-display font-semibold mb-1">{b.title}</h4>
          {b.notes && <p className="text-sm text-muted-foreground mb-2 whitespace-pre-line">{b.notes}</p>}
          <ul className="divide-y divide-border/60 border-y border-border/60">
            {b.exercises.map((e) => (
              <li key={e.id} className="py-3">
                <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                  <span className="text-sm font-medium">{e.exercise_name}</span>
                  <span className="text-sm text-muted-foreground tabular-nums">{prescription(e)}</span>
                </div>
                {e.notes && <p className="text-xs text-muted-foreground mt-1">{e.notes}</p>}
                {renderExercise?.(e)}
              </li>
            ))}
            {b.exercises.length === 0 && <li className="py-3 text-sm text-muted-foreground">Nessun esercizio.</li>}
          </ul>
        </section>
      ))}
    </div>
  );
}
