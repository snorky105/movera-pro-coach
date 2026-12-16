import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/query";

/** Prefisso di chiave: invalidandolo si aggiornano widget, grafici e tabelle. */
export const checkInsKey = (athleteId?: string) => ["check-ins", athleteId];

export async function fetchCheckIns(athleteId: string, from: string) {
  return unwrap(
    await supabase
      .from("check_ins")
      .select(
        "checkin_date, weight_kg, sleep_hours, sleep_quality, energy_level, soreness_level, steps, resting_hr, hrv_ms, shared",
      )
      .eq("athlete_id", athleteId)
      .gte("checkin_date", from)
      .order("checkin_date", { ascending: false }),
  );
}

export type CheckIn = Awaited<ReturnType<typeof fetchCheckIns>>[number];
