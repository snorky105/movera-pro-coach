import type { PlannedWorkout } from "@/lib/agenda";
import type { WorkoutExercise, WorkoutPlan } from "@/lib/plans";
import type { SetLog } from "@/lib/setLogs";

type Exercise = Pick<WorkoutExercise, "id" | "sets">;
type Block<E extends Exercise = Exercise> = { id: string; exercises: E[] };

/**
 * Il giorno della scheda da aprire: quello già iniziato oggi, quello in calendario, altrimenti
 * il successivo all'ultimo svolto. `planned` dice che è proprio il calendario a prevederlo.
 */
export function suggestBlock<B extends Block>(
  plan: { id: WorkoutPlan["id"]; blocks: B[] },
  planned: Pick<PlannedWorkout, "plan_id" | "block_id" | "day">[],
  logs: Pick<SetLog, "workout_exercise_id" | "log_date">[],
  today: string,
): { block: B | undefined; planned: boolean } {
  const { blocks } = plan;
  const due = planned.filter((p) => p.plan_id === plan.id && p.day === today);
  const isDue = (b: B | undefined) => !!b && due.some((p) => !p.block_id || p.block_id === b.id);
  const lastDay = (b: B) =>
    logs.reduce((max, l) => (l.log_date > max && b.exercises.some((e) => e.id === l.workout_exercise_id) ? l.log_date : max), "");
  const days = blocks.map(lastDay);

  const started = blocks[days.indexOf(today)];
  if (started) return { block: started, planned: isDue(started) };
  const scheduled = blocks.find((b) => due.some((p) => p.block_id === b.id));
  if (scheduled) return { block: scheduled, planned: true };
  const latest = days.reduce((max, d) => (d > max ? d : max), "");
  const next = latest ? blocks[(days.lastIndexOf(latest) + 1) % blocks.length] : blocks[0];
  return { block: next, planned: isDue(next) };
}

/** Serie registrate oggi e previste, per le righe di uno stesso esercizio. */
export function progressOf(group: Exercise[], logs: Pick<SetLog, "workout_exercise_id" | "log_date">[], today: string) {
  const count = (e: Exercise) => logs.filter((l) => l.workout_exercise_id === e.id && l.log_date === today).length;
  const total = group.reduce((n, e) => n + (e.sets ?? 1), 0);
  const did = group.reduce((n, e) => n + count(e), 0);
  return { did, total, done: group.every((e) => count(e) >= (e.sets ?? 1)) };
}
