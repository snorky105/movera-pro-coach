import type { LinkedAthlete } from "@/hooks/useLinkedAthletes";
import { supabase } from "@/integrations/supabase/client";
import type { CoachAthlete, CoachDailyLog } from "@/lib/coachExport";
import type { PlanTable } from "@/lib/plans";
import { fetchAll } from "@/lib/query";
import { fetchRosterPlans } from "@/lib/roster";

type CheckIn = {
  athlete_id: string;
  checkin_date: string;
  weight_kg: number | null;
  sleep_hours: number | null;
  steps: number | null;
};
type SetLog = {
  athlete_id: string;
  log_date: string;
  reps: number | null;
  load_kg: number | null;
  distance_m: number | null;
  duration_s: number | null;
};

/** Una riga per atleta e giorno: i check-in condivisi più gli allenamenti registrati. */
export function mergeDays(checkIns: CheckIn[], sets: SetLog[]): CoachDailyLog[] {
  const days = new Map<string, CoachDailyLog>();
  const day = (athlete_id: string, log_date: string) => {
    const key = `${athlete_id}|${log_date}`;
    if (!days.has(key))
      days.set(key, {
        athlete_id,
        log_date,
        trained: false,
        volume_kg: null,
        distance_m: null,
        duration_s: null,
        session_result: null,
        sleep_hours: null,
        steps: null,
        weight_kg: null,
      });
    return days.get(key)!;
  };
  for (const { athlete_id, checkin_date, weight_kg, sleep_hours, steps } of checkIns)
    Object.assign(day(athlete_id, checkin_date), { weight_kg, sleep_hours, steps });
  for (const s of sets) {
    const d = day(s.athlete_id, s.log_date);
    d.trained = true;
    // A corpo libero il volume resta vuoto, non zero.
    if (s.reps !== null && s.load_kg !== null) d.volume_kg = (d.volume_kg ?? 0) + s.reps * s.load_kg;
    if (s.distance_m !== null) d.distance_m = (d.distance_m ?? 0) + s.distance_m;
    if (s.duration_s !== null) d.duration_s = (d.duration_s ?? 0) + s.duration_s;
  }
  return [...days.values()].sort((a, b) => a.log_date.localeCompare(b.log_date));
}

export async function fetchLinkedLogs(ids: string[], start: string | null, end: string | null) {
  const from = start ?? "1900-01-01";
  const to = end ?? "9999-12-31";
  const [checkIns, sets] = await Promise.all([
    fetchAll((a, b) =>
      supabase
        .from("check_ins")
        .select("athlete_id, checkin_date, weight_kg, sleep_hours, steps")
        .in("athlete_id", ids)
        .gte("checkin_date", from)
        .lte("checkin_date", to)
        .order("id")
        .range(a, b),
    ),
    fetchAll((a, b) =>
      supabase
        .from("workout_set_logs")
        .select("athlete_id, log_date, reps, load_kg, distance_m, duration_s")
        .in("athlete_id", ids)
        .gte("log_date", from)
        .lte("log_date", to)
        .order("id")
        .range(a, b),
    ),
  ]);
  return mergeDays(checkIns, sets);
}

/** Atleti collegati nel formato del report, con i titoli dei piani attivi. */
export async function fetchLinkedAthletes(athletes: LinkedAthlete[], table: PlanTable): Promise<CoachAthlete[]> {
  if (!athletes.length) return [];
  const plans = await fetchRosterPlans(table, athletes.map((a) => a.id));
  return athletes.map((a) => ({
    id: a.id,
    full_name: a.name,
    email: a.email,
    goal: null,
    program:
      plans
        .filter((p) => p.athlete_id === a.id && p.status === "active")
        .map((p) => p.title)
        .join(", ") || null,
    status: "Attivo",
    notes: null,
  }));
}
