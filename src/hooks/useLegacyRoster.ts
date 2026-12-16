import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import type { CoachAthlete } from "@/lib/coachExport";
import { unwrap } from "@/lib/query";

export type LegacyAthlete = CoachAthlete;
export const LEGACY_ROSTER_KEY = "legacy-roster";

/** Atleti annotati a mano (tabella `athletes`) prima dei collegamenti. Non se ne aggiungono più. */
export async function fetchLegacyRoster(coachId: string): Promise<LegacyAthlete[]> {
  return unwrap(
    await supabase
      .from("athletes")
      .select("id, full_name, email, goal, program, status, notes")
      .eq("coach_id", coachId) // un admin leggerebbe anche quelli degli altri
      .order("full_name"),
  );
}

export function useLegacyRoster() {
  const { user } = useAuth();
  return useQuery({
    queryKey: [LEGACY_ROSTER_KEY, user?.id],
    queryFn: () => fetchLegacyRoster(user!.id),
    enabled: !!user,
  });
}
