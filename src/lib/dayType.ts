import { isCurrent, type PlannedWorkout } from "@/lib/agenda";
import { addDays } from "@/lib/dates";
import type { DayKind, PlanDay } from "@/lib/nutrition";

/** 1 = lunedì, come in nutrition_days.weekdays. */
export const weekdayOf = (day: string) => ((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;

/** Dal lunedì alla domenica della settimana che contiene `day`. */
export const weekOf = (day: string) => {
  const monday = addDays(day, 1 - weekdayOf(day));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
};

/** Giorni di allenamento in calendario, con i blocchi previsti (nessuno = scheda intera). */
export function trainingDays(
  planned: Pick<PlannedWorkout, "day" | "block_id" | "plan">[],
  today: string,
): Map<string, string[]> {
  const days = new Map<string, string[]>();
  for (const p of planned as PlannedWorkout[]) {
    if (!isCurrent(p, today)) continue;
    const blocks = days.get(p.day) ?? [];
    if (p.block_id) blocks.push(p.block_id);
    days.set(p.day, blocks);
  }
  return days;
}

type DayRule = Pick<PlanDay, "id" | "kind" | "weekdays" | "workout_block_id">;
export type ResolvedDay<T> = {
  day: T;
  /** Perché vale questa giornata, da spiegare a chi legge. */
  reason: "choice" | "weekday" | DayKind;
};

/**
 * Giornata del piano che vale in una data. Nell'ordine: scelta dell'atleta, giorno della settimana,
 * allenamento in calendario (ON) o riposo (OFF), giornata per ogni giorno. Con almeno una
 * giornata nel piano ne restituisce sempre una.
 */
export function resolveDay<T extends DayRule>(
  days: T[],
  date: string,
  { training, choice }: { training: Map<string, string[]>; choice?: string | null },
): ResolvedDay<T> | null {
  const chosen = choice && days.find((d) => d.id === choice);
  if (chosen) return { day: chosen, reason: "choice" };
  const weekday = days.find((d) => d.weekdays.includes(weekdayOf(date)));
  if (weekday) return { day: weekday, reason: "weekday" };

  const blocks = training.get(date);
  const kind: DayKind = blocks ? "training" : "rest";
  // Una giornata legata ad altri giorni della settimana si usa solo in mancanza di una libera.
  const free = [...days].sort((a, b) => Number(a.weekdays.length > 0) - Number(b.weekdays.length > 0));
  const forBlock = blocks && free.find((d) => d.workout_block_id && blocks.includes(d.workout_block_id));
  if (forBlock) return { day: forBlock, reason: "training" };
  const day =
    free.find((d) => d.kind === kind && !d.workout_block_id) ??
    free.find((d) => d.kind === "any" && !d.weekdays.length) ??
    free.find((d) => d.kind === kind) ??
    free[0];
  return day ? { day, reason: day.kind === kind ? kind : "any" } : null;
}
