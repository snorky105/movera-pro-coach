import { supabase } from "@/integrations/supabase/client";
import type { PlanTable } from "@/lib/plans";
import { fetchAll } from "@/lib/query";

// Letture su più atleti insieme. `ids` è sempre l'elenco degli atleti collegati.

export function fetchRosterCheckIns(ids: string[], from: string, to: string) {
  return fetchAll((a, b) =>
    supabase
      .from("check_ins")
      .select("athlete_id, checkin_date, weight_kg, sleep_hours, energy_level, soreness_level")
      .in("athlete_id", ids)
      .gte("checkin_date", from)
      .lte("checkin_date", to)
      .order("checkin_date", { ascending: false })
      .order("athlete_id")
      .range(a, b),
  );
}
export type RosterCheckIn = Awaited<ReturnType<typeof fetchRosterCheckIns>>[number];

export function fetchRosterPlans(table: PlanTable, ids: string[]) {
  return fetchAll((a, b) =>
    supabase
      .from(table)
      .select("id, athlete_id, title, status, owner, start_date, end_date")
      .in("athlete_id", ids)
      .order("updated_at", { ascending: false })
      .order("id")
      .range(a, b),
  );
}
export type RosterPlan = Awaited<ReturnType<typeof fetchRosterPlans>>[number];
