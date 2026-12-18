import { VolumeSummary } from "@/components/plans/VolumeSummary";
import { Badge } from "@/components/ui/badge";
import { formatDistance, formatDuration } from "@/lib/effort";
import { formatNumber } from "@/lib/numbers";
import type { WorkoutExercise } from "@/lib/plans";
import { restLabel } from "@/lib/restText";
import { formatMinutes, sessionMinutes } from "@/lib/training";
import type { BlockData } from "@/lib/workoutForm";

/** Es. "3 x 8-10, 80 kg", "6 x 400 m", "5 km in 25:00". */
function prescription(e: BlockData["exercises"][number]) {
  const effort =
    [e.distance_m && formatDistance(e.distance_m), e.duration_s && formatDuration(e.duration_s)]
      .filter(Boolean)
      .join(" in ") || e.reps;
  // "1 x 10 km" non aggiunge nulla.
  const single = e.sets === 1 && e.kind !== "load";
  return [
    effort ? (e.sets === null || single ? effort : `${e.sets} x ${effort}`) : e.sets !== null && `${e.sets} serie`,
    e.load_kg !== null && `${formatNumber(e.load_kg, 2)} kg`,
    e.rpe !== null && `RPE ${formatNumber(e.rpe)}`,
    restLabel(e) && `recupero ${restLabel(e)}`,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Contenuto di una scheda, o di un modello, in sola lettura. `renderExercise` aggiunge contenuti sotto ogni esercizio, `volume` le serie settimanali. */
export function WorkoutPlanView({ plan, renderExercise, volume = false }: {
  plan: { blocks: BlockData[] };
  volume?: boolean;
  renderExercise?: (exercise: WorkoutExercise) => React.ReactNode;
}) {
  if (!plan.blocks.length) return <p className="text-sm text-muted-foreground">Scheda senza blocchi.</p>;
  return (
    <div className="space-y-6">
      {plan.blocks.map((b, bi) => {
        const minutes = sessionMinutes(b.exercises);
        return (
        <section key={b.id ?? bi}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 mb-1">
            <h4 className="font-display font-bold">{b.title}</h4>
            {minutes !== null && <span className="text-sm text-muted-foreground">circa {formatMinutes(minutes)}</span>}
          </div>
          {b.notes && <p className="text-sm text-muted-foreground mb-2 whitespace-pre-line">{b.notes}</p>}
          <ul className="divide-y divide-border/60 border-y border-border/60">
            {b.exercises.map((e, ei) => (
              <li key={e.id ?? ei} className="py-3">
                <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
                    {e.exercise_name}
                    {e.techniques?.map((t) => <Badge key={t} variant="secondary">{t}</Badge>)}
                  </span>
                  <span className="text-sm text-muted-foreground tabular-nums">{prescription(e)}</span>
                </div>
                {e.technique_note && <p className="text-sm mt-1">{e.technique_note}</p>}
                {e.notes && <p className="text-xs text-muted-foreground mt-1">{e.notes}</p>}
                {renderExercise?.(e as WorkoutExercise)}
              </li>
            ))}
            {b.exercises.length === 0 && <li className="py-3 text-sm text-muted-foreground">Nessun esercizio.</li>}
          </ul>
        </section>
        );
      })}
      {volume && <VolumeSummary blocks={plan.blocks} />}
    </div>
  );
}
