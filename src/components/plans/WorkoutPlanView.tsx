import { formatDistance, formatDuration, formatPace } from "@/lib/effort";
import { formatNumber } from "@/lib/numbers";
import type { WorkoutExercise } from "@/lib/plans";
import type { BlockData } from "@/lib/workoutForm";

/** Es. "3 x 8-10, 80 kg", "6 x 400 m, ritmo 4:30/km", "5 km in 25:00". */
function prescription(e: BlockData["exercises"][number]) {
  const effort =
    [e.distance_m && formatDistance(e.distance_m, e.kind), e.duration_s && formatDuration(e.duration_s)]
      .filter(Boolean)
      .join(" in ") || e.reps;
  // "1 x 10 km" non aggiunge nulla.
  const single = e.sets === 1 && e.kind !== "load";
  return [
    effort ? (e.sets === null || single ? effort : `${e.sets} x ${effort}`) : e.sets !== null && `${e.sets} serie`,
    e.pace_s_km && `${e.kind === "bike" ? "" : "ritmo "}${formatPace(e.pace_s_km, e.kind)}`,
    e.load_kg !== null && `${formatNumber(e.load_kg, 2)} kg`,
    e.rpe !== null && `RPE ${formatNumber(e.rpe)}`,
    e.rest_seconds !== null && `recupero ${e.rest_seconds}"`,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Contenuto di una scheda, o di un modello, in sola lettura. `renderExercise` aggiunge contenuti sotto ogni esercizio. */
export function WorkoutPlanView({ plan, renderExercise }: {
  plan: { blocks: BlockData[] };
  renderExercise?: (exercise: WorkoutExercise) => React.ReactNode;
}) {
  if (!plan.blocks.length) return <p className="text-sm text-muted-foreground">Scheda senza blocchi.</p>;
  return (
    <div className="space-y-6">
      {plan.blocks.map((b, bi) => (
        <section key={b.id ?? bi}>
          <h4 className="font-display font-semibold mb-1">{b.title}</h4>
          {b.notes && <p className="text-sm text-muted-foreground mb-2 whitespace-pre-line">{b.notes}</p>}
          <ul className="divide-y divide-border/60 border-y border-border/60">
            {b.exercises.map((e, ei) => (
              <li key={e.id ?? ei} className="py-3">
                <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                  <span className="text-sm font-medium">{e.exercise_name}</span>
                  <span className="text-sm text-muted-foreground tabular-nums">{prescription(e)}</span>
                </div>
                {e.notes && <p className="text-xs text-muted-foreground mt-1">{e.notes}</p>}
                {renderExercise?.(e as WorkoutExercise)}
              </li>
            ))}
            {b.exercises.length === 0 && <li className="py-3 text-sm text-muted-foreground">Nessun esercizio.</li>}
          </ul>
        </section>
      ))}
    </div>
  );
}
