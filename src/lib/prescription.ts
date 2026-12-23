import { formatDistance, formatDuration } from "@/lib/effort";
import type { BlockData } from "@/lib/workoutForm";

type Exercise = BlockData["exercises"][number];

/** Es. "3 x 8-10", "6 x 400 m", "5 km in 25:00". */
export function setsText(e: Exercise): string {
  const effort =
    [e.distance_m && formatDistance(e.distance_m), e.duration_s && formatDuration(e.duration_s)]
      .filter(Boolean)
      .join(" in ") || e.reps;
  // "1 x 10 km" non aggiunge nulla.
  const single = e.sets === 1 && e.kind !== "load";
  if (effort) return e.sets === null || single ? effort : `${e.sets} x ${effort}`;
  return e.sets === null ? "" : `${e.sets} serie`;
}
