import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { fetchRecipes, recipesKey } from "@/lib/recipes";

export function useRecipes() {
  const userId = useAuth().user?.id;
  return useQuery({ queryKey: recipesKey(userId), queryFn: fetchRecipes, enabled: !!userId });
}
