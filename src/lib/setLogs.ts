import { supabase } from "@/integrations/supabase/client";
import { describePace, formatDistance, formatDuration, type ExerciseKind } from "@/lib/effort";
import { formatNumber } from "@/lib/numbers";
import { unwrap } from "@/lib/query";

export const setLogsKey = (athleteId?: string) => ["set-logs", athleteId];

export async function fetchSetLogs(athleteId: string, from: string) {
  return unwrap(
    await supabase
      .from("workout_set_logs")
      .select("workout_exercise_id, log_date, set_number, reps, load_kg, distance_m, duration_s")
      .eq("athlete_id", athleteId)
      .gte("log_date", from)
      .order("log_date", { ascending: false })
      .order("set_number"),
  );
}
export type SetLog = Awaited<ReturnType<typeof fetchSetLogs>>[number];

/** Serie dell'ultima sessione di un esercizio, facoltativamente prima di un certo giorno. */
export function lastSession(logs: SetLog[], exerciseId: string, before?: string): SetLog[] {
  const own = logs.filter((l) => l.workout_exercise_id === exerciseId && (!before || l.log_date < before));
  const day = own.reduce((max, l) => (l.log_date > max ? l.log_date : max), "");
  return own.filter((l) => l.log_date === day).sort((a, b) => a.set_number - b.set_number);
}

/** Es. "5 rip. x 100 kg" oppure "5 km in 25:00 (5:00/km)". */
export const describeSets = (sets: SetLog[], kind: ExerciseKind = "load") =>
  sets
    .map((s) => {
      const effort = [s.distance_m && formatDistance(s.distance_m, kind), s.duration_s && formatDuration(s.duration_s)];
      const pace = describePace(s.distance_m, s.duration_s, kind);
      return [
        s.reps != null && `${s.reps} rip.`,
        effort.filter(Boolean).join(" in "),
        s.load_kg != null && `${formatNumber(s.load_kg, 2)} kg`,
      ]
        .filter(Boolean)
        .join(" x ")
        .concat(pace ? ` (${pace})` : "");
    })
    .join(", ");
