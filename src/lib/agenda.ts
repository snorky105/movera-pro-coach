import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { addDays } from "@/lib/dates";
import { fetchAll, unwrap } from "@/lib/query";

// Tutto ciò che sta in calendario condivide il prefisso ["calendar"]: un salvataggio aggiorna ogni vista.
export const CALENDAR_KEY = ["calendar"];

/** Mezzanotte locale di un giorno, come istante. */
const startOf = (day: string) => new Date(`${day}T00:00:00`).toISOString();

export function fetchPlanned(ids: string[], from: string, to: string) {
  return fetchAll((a, b) =>
    supabase
      .from("planned_workouts")
      .select(
        "id, athlete_id, plan_id, block_id, day, notes, plan:workout_plans!planned_workouts_plan_fk(title, status), block:workout_blocks!planned_workouts_block_fk(title)",
      )
      .in("athlete_id", ids)
      .gte("day", from)
      .lte("day", to)
      .order("day")
      .order("id")
      .range(a, b),
  );
}
export type PlannedWorkout = Awaited<ReturnType<typeof fetchPlanned>>[number];

export const plannedTitle = (p: PlannedWorkout) =>
  [p.plan?.title ?? "Allenamento", p.block?.title].filter(Boolean).join(" - ");

/** Una scheda archiviata non si può più seguire: i suoi giorni futuri non vanno mostrati. */
export const isCurrent = (p: PlannedWorkout, today: string) => p.day < today || p.plan?.status === "active";

/** Appuntamenti dell'utente, dal lato di chi li dà o di chi li riceve. */
export function fetchAppointments(side: "athlete_id" | "professional_id", userId: string, from: string, to: string) {
  return fetchAll((a, b) =>
    supabase
      .from("appointments")
      .select(
        "id, professional_id, athlete_id, title, starts_at, duration_min, place, notes, cancelled_at, athlete:profiles!appointments_athlete_id_fkey(full_name), professional:profiles!appointments_professional_id_fkey(full_name)",
      )
      .eq(side, userId)
      .gte("starts_at", startOf(from))
      .lt("starts_at", startOf(addDays(to, 1)))
      .order("starts_at")
      .order("id")
      .range(a, b),
  );
}
export type Appointment = Awaited<ReturnType<typeof fetchAppointments>>[number];

/** L'atleta gestisce i propri giorni solo se nessun coach lo segue: lo decide il database. */
export async function fetchHasCoach() {
  return unwrap(await supabase.rpc("i_have_a_coach"));
}

const requireRow = (rows: unknown[] | null) => {
  if (!rows?.length) throw new Error("Elemento non trovato o non modificabile.");
};

export type PlannedValues = { plan_id: string; block_id: string | null; day: string; notes: string | null };

export async function savePlanned(athleteId: string, id: string | null, values: PlannedValues) {
  const table = supabase.from("planned_workouts");
  const res = id
    ? await table.update(values).eq("id", id).select("id")
    : await table.insert({ ...values, athlete_id: athleteId }).select("id");
  if (res.error && "code" in res.error && res.error.code === "23505")
    throw new Error("Questo allenamento è già in programma in quel giorno.");
  requireRow(unwrap(res));
}

export async function deletePlanned(id: string) {
  requireRow(unwrap(await supabase.from("planned_workouts").delete().eq("id", id).select("id")));
}

export type WeekPattern = Record<number, string>; // 0 = lunedì; valore: id del blocco oppure WHOLE_PLAN
export const WHOLE_PLAN = "scheda";
export const REST = "riposo";

/** Dal modello settimanale ai singoli giorni del periodo. */
export function expandPattern(pattern: WeekPattern, from: string, to: string) {
  const items: { day: string; block_id: string | null }[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const value = pattern[(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7];
    if (value && value !== REST) items.push({ day, block_id: value === WHOLE_PLAN ? null : value });
  }
  return items;
}

/** Sostituisce i giorni della scheda nel periodo; un elenco vuoto li toglie tutti. */
export async function scheduleWorkouts(
  athleteId: string, planId: string, from: string, to: string, items: ReturnType<typeof expandPattern>,
) {
  unwrap(
    await supabase.rpc("schedule_workouts", {
      _athlete_id: athleteId, _plan_id: planId, _from: from, _to: to, _items: items,
    }),
  );
}

export type AppointmentValues = Required<
  Pick<TablesUpdate<"appointments">, "title" | "starts_at" | "duration_min" | "place" | "notes">
>;

export async function saveAppointment(athleteId: string, id: string | null, values: AppointmentValues) {
  const table = supabase.from("appointments");
  requireRow(
    unwrap(
      id
        ? await table.update(values).eq("id", id).select("id")
        : await table.insert({ ...values, athlete_id: athleteId }).select("id"),
    ),
  );
}

export async function cancelAppointment(id: string) {
  unwrap(await supabase.rpc("cancel_appointment", { _id: id }));
}
