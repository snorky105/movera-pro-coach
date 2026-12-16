import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { fetchTemplates, templatesKey } from "@/lib/templates";

export function useTemplates(enabled = true) {
  const { user } = useAuth();
  return useQuery({ queryKey: templatesKey(user?.id), queryFn: fetchTemplates, enabled: enabled && !!user });
}
