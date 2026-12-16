import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { ExerciseKind } from "@/lib/effort";
import { unwrap } from "@/lib/query";

/** Catalogo degli sport, in ordine alfabetico, con nome e tipo di esercizio di ognuno. */
export function useSports() {
  const { data: sports = [], error } = useQuery({
    queryKey: ["sports"],
    queryFn: async () => unwrap(await supabase.from("sports").select("id, name, default_kind").order("name")),
    staleTime: Infinity, // cambia di rado
  });
  const find = (id: string | null) => sports.find((s) => s.id === id);
  return {
    sports,
    error,
    nameOf: (id: string) => find(id)?.name ?? id,
    /** Tipo proposto per i nuovi esercizi. */
    kindOf: (id: string | null): ExerciseKind => find(id)?.default_kind ?? "load",
  };
}
