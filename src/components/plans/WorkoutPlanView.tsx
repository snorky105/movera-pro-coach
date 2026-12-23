import { useState } from "react";
import { BlockPicker } from "@/components/plans/BlockPicker";
import { VolumeSummary } from "@/components/plans/VolumeSummary";
import { ExerciseVideo } from "@/components/ExerciseVideo";
import { Badge } from "@/components/ui/badge";
import { formatDistance, formatDuration } from "@/lib/effort";
import { groupExercises } from "@/lib/exerciseGroups";
import { formatNumber } from "@/lib/numbers";
import type { WorkoutExercise } from "@/lib/plans";
import { restLabel } from "@/lib/restText";
import { formatMinutes, sessionMinutes } from "@/lib/training";
import type { BlockData } from "@/lib/workoutForm";

/** Es. "3 x 8-10, 80 kg", "6 x 400 m", "5 km in 25:00". */
export function prescription(e: BlockData["exercises"][number]) {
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

/** `position` e `group` servono quando l'esercizio ha serie con parametri diversi. */
export type RenderExercise = (exercise: WorkoutExercise, position: number, group: WorkoutExercise[]) => React.ReactNode;
type Exercise = BlockData["exercises"][number];

export const Techniques = ({ exercise: e }: { exercise: Exercise }) => (
  <>{e.techniques?.map((t) => <Badge key={t} variant="secondary">{t}</Badge>)}</>
);

/** Un esercizio si legge una volta sola, anche se le serie sono divise in gruppi. */
function ExerciseItem({ group, render }: { group: Exercise[]; render?: RenderExercise }) {
  const [first] = group;
  const split = group.length > 1;
  const total = group.reduce((n, e) => n + (e.sets ?? 0), 0);
  const details = (e: Exercise, i: number) => (
    <>
      {e.technique_note && <p className="text-sm mt-1">{e.technique_note}</p>}
      {render?.(e as WorkoutExercise, i, group as WorkoutExercise[])}
    </>
  );
  return (
    <li className="py-3">
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
          {first.exercise_name}
          {!split && <Techniques exercise={first} />}
        </span>
        <span className="text-sm text-muted-foreground tabular-nums">
          {split ? total > 0 && `${total} ${first.kind === "load" ? "serie" : "ripetute"} in tutto` : prescription(first)}
        </span>
      </div>
      {group.map((e, i) => e.notes && <p key={i} className="text-xs text-muted-foreground mt-1">{e.notes}</p>)}
      {group.map((e, i) => <ExerciseVideo key={i} name={first.exercise_name} video_url={e.video_url} video_path={e.video_path} />)}
      {split ? (
        <ol aria-label={`Gruppi di serie di ${first.exercise_name}`} className="mt-3 space-y-3 border-l-2 border-border pl-4">
          {group.map((e, i) => (
            <li key={e.id ?? i}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm tabular-nums">
                {prescription(e) || "Serie libere"}
                <Techniques exercise={e} />
              </div>
              {details(e, i)}
            </li>
          ))}
        </ol>
      ) : (
        details(first, 0)
      )}
    </li>
  );
}

/** Contenuto di una scheda, o di un modello, in sola lettura. `renderExercise` aggiunge contenuti sotto ogni esercizio, `volume` le serie settimanali, `pick` mostra un giorno alla volta. */
export function WorkoutPlanView({ plan, renderExercise, volume = false, pick = false, athleteId }: {
  plan: { blocks: BlockData[] };
  /** Di chi è la scheda: decide con quali regole si contano le serie. */
  athleteId?: string;
  volume?: boolean;
  pick?: boolean;
  renderExercise?: RenderExercise;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  if (!plan.blocks.length) return <p className="text-sm text-muted-foreground">Scheda senza blocchi.</p>;
  const choices = pick && plan.blocks.length > 1 ? plan.blocks.flatMap((b) => (b.id ? [{ id: b.id, title: b.title }] : [])) : [];
  const chosen = choices.find((c) => c.id === picked)?.id ?? choices[0]?.id;
  return (
    <div className="space-y-6">
      {chosen && <BlockPicker blocks={choices} value={chosen} onChange={setPicked} />}
      {plan.blocks.map((b, bi) => {
        if (chosen && b.id !== chosen) return null;
        const minutes = sessionMinutes(b.exercises);
        return (
        <section key={b.id ?? bi}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 mb-1">
            <h4 className="font-display font-bold">{b.title}</h4>
            {minutes !== null && <span className="text-sm text-muted-foreground">circa {formatMinutes(minutes)}</span>}
          </div>
          {b.notes && <p className="text-sm text-muted-foreground mb-2 whitespace-pre-line">{b.notes}</p>}
          <ul className="divide-y divide-border/60 border-y border-border/60">
            {groupExercises(b.exercises).map((group, i) => <ExerciseItem key={group[0].id ?? i} group={group} render={renderExercise} />)}
            {b.exercises.length === 0 && <li className="py-3 text-sm text-muted-foreground">Nessun esercizio.</li>}
          </ul>
        </section>
        );
      })}
      {volume && <VolumeSummary blocks={plan.blocks} athleteId={athleteId} />}
    </div>
  );
}
