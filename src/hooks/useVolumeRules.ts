import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { DEFAULT_RULES, fetchVolumeRules, volumeRulesKey, type VolumeRules } from "@/lib/volumeRules";

/** Le regole con cui contare. Un atleta che guarda i propri dati usa quelle del suo coach. */
export function useVolumeRules(athleteId?: string): VolumeRules {
  const { user } = useAuth();
  const { data } = useQuery({ queryKey: volumeRulesKey(user?.id), queryFn: fetchVolumeRules, enabled: !!user });
  const mine = data?.find((r) => r.user_id === user?.id);
  const coach = data?.find((r) => r.user_id !== user?.id);
  return (athleteId && athleteId === user?.id ? coach ?? mine : mine)?.rules ?? DEFAULT_RULES;
}
