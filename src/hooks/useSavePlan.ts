import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { setPlanStatus, type PlanTable } from "@/lib/plans";

/** Salvataggio da un editor, con attivazione facoltativa. `save` restituisce l'id del piano salvato. */
export function useSavePlan<T>({ table, save, draft, queryKeys, activated, onClose }: {
  table: PlanTable;
  save: (values: T) => Promise<string | null>;
  draft: { discard: () => void };
  /** Elenchi da ricaricare. */
  queryKeys: unknown[][];
  /** Messaggio dopo l'attivazione. */
  activated: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ values, activate }: { values: T; activate: boolean }) => {
      const id = await save(values);
      if (!activate || !id) return "saved" as const;
      // Il piano ormai esiste: se non si attiva non va salvato di nuovo, o ce ne sarebbero due.
      try {
        await setPlanStatus(table, id, "active");
        return "active" as const;
      } catch {
        return "inactive" as const;
      }
    },
    onSuccess: (outcome) => {
      if (outcome === "inactive")
        toast({ title: "Salvataggio riuscito, attivazione no", description: "È tra le bozze: premi Attiva nell'elenco.", variant: "destructive" });
      else toast({ title: outcome === "saved" ? "Salvato" : activated });
      draft.discard();
      for (const queryKey of queryKeys) queryClient.invalidateQueries({ queryKey });
      onClose();
    },
    onError: (e) => toast({ title: "Salvataggio non riuscito", description: e.message, variant: "destructive" }),
  });
}
