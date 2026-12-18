import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { defaultExerciseLibrary, fetchCustomExercises } from "@/lib/exercises";
import {
  addFavorite,
  buildIndex,
  favoritesKey,
  fetchFavorites,
  fetchRecentPlans,
  recentExercises,
  recentKey,
  removeFavorites,
} from "@/lib/exerciseSearch";
import { normalizeName } from "@/lib/muscles";
import { sportDrills } from "@/lib/sports";

/** Esercizi preferiti di chi sta usando l'app. */
export function useFavorites() {
  const userId = useAuth().user?.id;
  const queryClient = useQueryClient();
  const queryKey = favoritesKey(userId);
  // Se la lettura fallisce la ricerca funziona lo stesso, senza preferiti.
  const { data: names = [] } = useQuery({ queryKey, queryFn: fetchFavorites, enabled: !!userId });
  const saved = (name: string) => names.filter((n) => normalizeName(n) === normalizeName(name));
  const { mutate } = useMutation({
    mutationFn: (name: string) => (saved(name).length ? removeFavorites(saved(name)) : addFavorite(name)),
    onError: (e) => toast({ title: "Preferito non salvato", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
  return { names, has: (name: string) => saved(name).length > 0, toggle: (name: string) => mutate(name) };
}

/** Tutto ciò che serve alla ricerca: libreria, esercizi personali, ultimi usati e preferiti. */
export function useExerciseSearch({ sport, athleteId, withLoad }: { sport: string | null; athleteId: string | null; withLoad: boolean }) {
  const userId = useAuth().user?.id;
  const favorites = useFavorites();
  const { names } = favorites;
  const custom = useQuery({ queryKey: ["custom-exercises", userId], queryFn: fetchCustomExercises, enabled: !!userId, staleTime: 0 });
  const plans = useQuery({ queryKey: recentKey(userId), queryFn: () => fetchRecentPlans(userId!), enabled: !!userId });
  const recents = useMemo(() => recentExercises(plans.data ?? [], athleteId, withLoad), [plans.data, athleteId, withLoad]);
  const index = useMemo(
    () => buildIndex([...sportDrills(sport), ...defaultExerciseLibrary, ...(custom.data ?? [])], recents, names),
    [sport, custom.data, recents, names],
  );
  return { index, recents, favorites };
}
export type ExerciseSearchData = ReturnType<typeof useExerciseSearch>;
