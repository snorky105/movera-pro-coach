import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { fetchNutritionTemplates, nutritionTemplatesKey } from "@/lib/nutritionTemplates";

export function useNutritionTemplates() {
  const userId = useAuth().user?.id;
  return useQuery({ queryKey: nutritionTemplatesKey(userId), queryFn: fetchNutritionTemplates, enabled: !!userId });
}
