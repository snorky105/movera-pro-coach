import { supabase } from "@/integrations/supabase/client";
import type { Enums } from "@/integrations/supabase/types";
import { flushEmails } from "@/lib/notify";
import { unwrap } from "@/lib/query";

export type AssignmentType = Enums<"assignment_type">;
export type AssignmentStatus = Enums<"assignment_status">;

export const ASSIGNMENT_LABELS: Record<AssignmentType, string> = {
  coaching: "Coaching",
  nutrition: "Nutrizione",
};

/** Le transizioni ammesse sono decise dal trigger tg_validate_assignment. */
export async function setAssignmentStatus(id: string, status: AssignmentStatus) {
  const rows = unwrap(
    await supabase.from("athlete_assignments").update({ status }).eq("id", id).select("id"),
  );
  if (!rows.length) throw new Error("Collegamento non trovato o non modificabile.");
  flushEmails();
}
