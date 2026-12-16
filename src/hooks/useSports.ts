import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/query";

/** Catalogo degli sport, in ordine alfabetico, e nome di uno sport dal suo id. */
export function useSports() {
  const { data: sports = [], error } = useQuery({
    queryKey: ["sports"],
    queryFn: async () => unwrap(await supabase.from("sports").select("id, name").order("name")),
    staleTime: Infinity, // cambia di rado
  });
  return { sports, error, nameOf: (id: string) => sports.find((s) => s.id === id)?.name ?? id };
}
