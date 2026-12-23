import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import type { AssignmentType } from "@/lib/assignments";
import { brandsKey, fetchBrands, type Brand } from "@/lib/brand";
import { athleteTeamKey, fetchAthleteTeam } from "@/pages/AthleteTeam";

/** Quello nel menu: il coach, altrimenti il nutrizionista. */
export const menuBrand = ({ coaching, nutrition }: Partial<Record<AssignmentType, Brand>>) =>
  [coaching, nutrition].find((b) => b?.name || b?.logo_path);

const NONE: Partial<Record<AssignmentType, Brand>> = {};

/** Per l'atleta: i marchi di chi lo segue adesso, per ruolo. */
export function useMyBrands(enabled = true): Partial<Record<AssignmentType, Brand>> {
  const { user } = useAuth();
  const on = enabled && !!user;
  const team = useQuery({ queryKey: athleteTeamKey(user?.id), queryFn: () => fetchAthleteTeam(user!.id), enabled: on });
  const brands = useQuery({ queryKey: brandsKey(user?.id), queryFn: fetchBrands, enabled: on, staleTime: 5 * 60_000 });
  if (!on || !team.data || !brands.data) return NONE;
  const of = (type: AssignmentType) => {
    const pro = team.data.find((a) => a.assignment_type === type && a.status === "active");
    return pro && brands.data.find((b) => b.user_id === pro.professional_id);
  };
  return { coaching: of("coaching"), nutrition: of("nutrition") };
}
