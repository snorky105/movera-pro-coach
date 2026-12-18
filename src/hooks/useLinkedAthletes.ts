import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import type { AssignmentType } from "@/lib/assignments";
import { fetchAthletesWithoutConsent } from "@/lib/consent";
import { distinguish } from "@/lib/homonyms";
import { fetchAll } from "@/lib/query";

export type LinkedAthlete = { id: string; name: string; email: string | null };

/**
 * Atleti con assegnamento attivo per il ruolo in uso. Il filtro sul tipo serve: chi è
 * sia coach sia nutrizionista riceverebbe dall'RLS anche gli atleti dell'altro ruolo.
 */
export function useLinkedAthletes() {
  const { user, activeRole } = useAuth();
  const type: AssignmentType = activeRole === "nutrizionista" ? "nutrition" : "coaching";
  const query = useQuery({
    queryKey: ["linked-athletes", user?.id, type],
    queryFn: async () => {
      const fetchRows = () => fetchAll((from, to) =>
        supabase
          .from("athlete_assignments")
          .select("id, status, created_at, initiated_by, athlete_id, invited_email, athlete:profiles!athlete_assignments_athlete_id_fkey(full_name)")
          .eq("professional_id", user!.id)
          .eq("assignment_type", type)
          .in("status", ["active", "pending"])
          .order("id")
          .range(from, to),
      );
      const [rows, blocked] = await Promise.all([fetchRows(), fetchAthletesWithoutConsent()]);
      const athletes: LinkedAthlete[] = distinguish(
        rows
          .filter((r) => r.status === "active")
          .map((r) => ({
            id: r.athlete_id,
            name: r.athlete?.full_name || r.invited_email || "Atleta",
            email: r.invited_email,
            since: r.created_at,
          })),
      )
        .map(({ id, name, email }) => ({ id, name: name + (blocked.includes(id) ? " (manca il consenso)" : ""), email }))
        .sort((a, b) => a.name.localeCompare(b.name, "it"));
      const waiting = rows.filter((r) => r.status === "pending");
      const requests = waiting.filter((r) => r.initiated_by === "athlete").length;
      return { athletes, pending: waiting.length - requests, requests };
    },
    enabled: !!user && (activeRole === "coach" || activeRole === "nutrizionista"),
  });
  return { ...query, type };
}
