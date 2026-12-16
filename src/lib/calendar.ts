import { supabase } from "@/integrations/supabase/client";
import { addDays } from "@/lib/dates";
import { fetchAll } from "@/lib/query";
import { fetchRosterCheckIns, fetchRosterPlans } from "@/lib/roster";

export type EventKind = "workout" | "check-in" | "measure" | "plan";
export type CalendarEvent = { day: string; athleteId: string; kind: EventKind; label: string };

/** Le settimane (lunedì-domenica) che coprono il mese 'yyyy-MM', come elenco di giorni. */
export function monthGrid(month: string): string[] {
  const first = `${month}-01`;
  const weekday = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = lunedì
  const days: string[] = [];
  for (let day = addDays(first, -weekday); day.slice(0, 7) <= month || days.length % 7 !== 0; day = addDays(day, 1))
    days.push(day);
  return days;
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

/**
 * Eventi con una data reale a schema. Non esiste una tabella di appuntamenti, quindi
 * il calendario non mostra né crea sessioni programmate.
 */
export async function fetchEvents(ids: string[], from: string, to: string): Promise<CalendarEvent[]> {
  const [checkIns, sets, measures, workouts, diets] = await Promise.all([
    fetchRosterCheckIns(ids, from, to),
    fetchAll((a, b) =>
      supabase
        .from("workout_set_logs")
        .select("athlete_id, log_date")
        .in("athlete_id", ids)
        .gte("log_date", from)
        .lte("log_date", to)
        .order("id")
        .range(a, b),
    ),
    fetchAll((a, b) =>
      supabase
        .from("body_measurements")
        .select("athlete_id, measured_at")
        .in("athlete_id", ids)
        .gte("measured_at", from)
        .lte("measured_at", to)
        .order("id")
        .range(a, b),
    ),
    fetchRosterPlans("workout_plans", ids),
    fetchRosterPlans("nutrition_plans", ids),
  ]);

  const events: CalendarEvent[] = [
    ...checkIns.map((c) => ({ day: c.checkin_date, athleteId: c.athlete_id, kind: "check-in" as const, label: "Check-in" })),
    ...sets.map((s) => ({ day: s.log_date, athleteId: s.athlete_id, kind: "workout" as const, label: "Allenamento svolto" })),
    ...measures.map((m) => ({ day: m.measured_at, athleteId: m.athlete_id, kind: "measure" as const, label: "Misure corporee" })),
    ...[...workouts, ...diets]
      .filter((p) => p.status === "active")
      .flatMap((p) => [
        { day: p.start_date, athleteId: p.athlete_id, kind: "plan" as const, label: `Inizio: ${p.title}` },
        { day: p.end_date, athleteId: p.athlete_id, kind: "plan" as const, label: `Fine: ${p.title}` },
      ])
      .filter((e) => e.day !== null && e.day >= from && e.day <= to),
  ];
  // Più serie nello stesso giorno sono un solo allenamento.
  const unique = new Map(events.map((e) => [`${e.day}|${e.athleteId}|${e.label}`, e]));
  return [...unique.values()];
}
