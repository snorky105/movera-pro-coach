import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import type { AssignmentType } from "@/lib/assignments";
import { athleteTeamKey, fetchAthleteTeam } from "@/pages/AthleteTeam";

/** L'atleta corrente ha un professionista attivo di questo tipo? `undefined` finché non si sa. */
export function useFollowedBy(type: AssignmentType, enabled: boolean): boolean | undefined {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: athleteTeamKey(user?.id),
    queryFn: () => fetchAthleteTeam(user!.id),
    enabled: enabled && !!user,
  });
  return data?.some((a) => a.assignment_type === type && a.status === "active");
}
