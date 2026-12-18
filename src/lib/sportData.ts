import { supabase } from "@/integrations/supabase/client";
import { addDays } from "@/lib/dates";
import { fetchAll, unwrap } from "@/lib/query";
import { DISCIPLINES } from "@/lib/sports";
import type { TestId } from "@/lib/sportTests";
import { mondayOf } from "@/lib/training";

/* ---------- Test ---------- */

export const testsKey = (athleteId: string) => ["performance-tests", athleteId];

/** In ordine di data: l'ultimo è il più recente. */
export function fetchTests(athleteId: string) {
  return fetchAll((a, b) =>
    supabase
      .from("performance_tests")
      .select("id, test, test_date, value, created_by")
      .eq("athlete_id", athleteId)
      .order("test_date")
      .order("created_at")
      .order("id")
      .range(a, b),
  );
}
export type TestResult = Awaited<ReturnType<typeof fetchTests>>[number];

export async function addTest(athleteId: string, test: TestId, test_date: string, value: number) {
  unwrap(await supabase.from("performance_tests").insert({ athlete_id: athleteId, test, test_date, value }));
}

const requireRow = (rows: unknown[] | null) => {
  if (!rows?.length) throw new Error("Elemento non trovato o non modificabile.");
};
export const deleteTest = async (id: string) =>
  requireRow(unwrap(await supabase.from("performance_tests").delete().eq("id", id).select("id")));

/* ---------- Sedute e gare ---------- */

export const sessionsKey = (athleteId: string) => ["sport-sessions", athleteId];

export function fetchSessions(athleteId: string, from: string) {
  return fetchAll((a, b) =>
    supabase
      .from("sport_sessions")
      .select("id, sport, session_date, is_match, duration_min, rpe, distance_m, notes")
      .eq("athlete_id", athleteId)
      .gte("session_date", from)
      .order("session_date", { ascending: false })
      .order("id")
      .range(a, b),
  );
}
export type SportSession = Awaited<ReturnType<typeof fetchSessions>>[number];

export async function saveSession(athleteId: string, id: string | undefined, values: Omit<SportSession, "id">) {
  const table = supabase.from("sport_sessions");
  requireRow(
    unwrap(
      id
        ? await table.update(values).eq("id", id).select("id")
        : await table.insert({ ...values, athlete_id: athleteId }).select("id"),
    ),
  );
}
export const deleteSession = async (id: string) =>
  requireRow(unwrap(await supabase.from("sport_sessions").delete().eq("id", id).select("id")));

/** Distanze registrate nelle serie delle schede, con lo sport della scheda. */
export function fetchPlanDistances(athleteId: string, from: string) {
  return fetchAll((a, b) =>
    supabase
      .from("workout_set_logs")
      .select(
        "id, log_date, distance_m, exercise:workout_exercises!workout_set_logs_exercise_fk(block:workout_blocks!workout_exercises_block_fk(plan:workout_plans!workout_blocks_plan_fk(sport)))",
      )
      .eq("athlete_id", athleteId)
      .gte("log_date", from)
      .gt("distance_m", 0)
      .order("id")
      .range(a, b),
  );
}

/* ---------- Carico ---------- */

/** Carico della seduta (metodo Foster): minuti per fatica percepita. */
export const sessionLoad = (s: Pick<SportSession, "duration_min" | "rpe">) => s.duration_min * s.rpe;

export type Week = { monday: string; minutes: number; load: number };

/** Le ultime `count` settimane fino a oggi, anche quelle vuote. */
export function weeklyLoad(sessions: SportSession[], today: string, count = 8): Week[] {
  const weeks = Array.from({ length: count }, (_, i) => ({ monday: addDays(mondayOf(today), (i - count + 1) * 7), minutes: 0, load: 0 }));
  for (const s of sessions) {
    const week = weeks.find((w) => w.monday === mondayOf(s.session_date));
    if (!week) continue;
    week.minutes += s.duration_min;
    week.load += sessionLoad(s);
  }
  return weeks;
}

type PlanDistance = Pick<Awaited<ReturnType<typeof fetchPlanDistances>>[number], "log_date" | "distance_m" | "exercise">;

export type Distances = Record<"run" | "bike" | "swim", number>;

/**
 * Metri per disciplina dal lunedì indicato. Un allenamento può stare sia nelle sedute sia nelle serie
 * della scheda: per ogni giorno si tiene la somma più alta delle due, così non si conta due volte.
 */
export function weeklyDistance(
  sessions: SportSession[],
  logs: PlanDistance[],
  monday: string,
): Distances {
  const days = new Map<string, [session: number, plan: number]>();
  const add = (day: string, kind: string, source: 0 | 1, meters: number) => {
    if (mondayOf(day) !== monday) return;
    const key = `${kind}|${day}`;
    const entry = days.get(key) ?? [0, 0];
    entry[source] += meters;
    days.set(key, entry);
  };
  for (const s of sessions) {
    const kind = DISCIPLINES[s.sport];
    if (kind && s.distance_m) add(s.session_date, kind, 0, s.distance_m);
  }
  for (const l of logs) {
    // La disciplina la dice lo sport della scheda: senza sport, o con più discipline insieme, non si conta.
    const kind = DISCIPLINES[l.exercise?.block?.plan?.sport ?? ""];
    if (kind && l.distance_m) add(l.log_date, kind, 1, l.distance_m);
  }

  const total: Distances = { run: 0, bike: 0, swim: 0 };
  for (const [key, sums] of days) {
    const kind = key.split("|")[0];
    if (kind in total) total[kind as keyof Distances] += Math.max(...sums);
  }
  return total;
}
