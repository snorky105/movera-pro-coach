import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { fetchFoods, foodsKey } from "@/lib/foods";

/** Catalogo degli alimenti: cambia di rado, si rilegge solo dopo una modifica. */
export function useFoods() {
  const userId = useAuth().user?.id;
  const query = useQuery({ queryKey: foodsKey(userId), queryFn: fetchFoods, enabled: !!userId, staleTime: 30 * 60_000 });
  return { foods: query.data ?? [], error: query.error, ready: !query.isPending };
}
