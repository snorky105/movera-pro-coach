import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import type { Json } from "@/integrations/supabase/types";
import { plansKey, type PlanStatus, type PlanTable } from "@/lib/plans";

type Props = {
  title: string;
  table: PlanTable;
  athleteId: string;
  status?: PlanStatus;
  /** Valida e restituisce il piano da salvare, oppure il messaggio d'errore. */
  build: () => { error?: string; plan?: Json };
  save: (athleteId: string, plan: Json) => Promise<unknown>;
  onClose: () => void;
  children: React.ReactNode;
};

/** Cornice comune agli editor di schede e piani alimentari. */
export function PlanEditorDialog({ title, table, athleteId, status, build, save, onClose, children }: Props) {
  const queryClient = useQueryClient();
  const own = useAuth().user?.id === athleteId;
  const mutation = useMutation({
    mutationFn: (plan: Json) => save(athleteId, plan),
    onSuccess: () => {
      toast({ title: "Salvato" });
      queryClient.invalidateQueries({ queryKey: plansKey(table, athleteId) });
      onClose();
    },
    onError: (e) => toast({ title: "Salvataggio non riuscito", description: e.message, variant: "destructive" }),
  });

  const submit = () => {
    const { error, plan } = build();
    if (error) {
      toast({ title: "Controlla i dati", description: error, variant: "destructive" });
      return;
    }
    mutation.mutate(plan);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      {/* Un clic fuori non deve far perdere il lavoro. */}
      <DialogContent
        className="max-w-4xl max-h-[92vh] overflow-y-auto"
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {own
              ? "Le bozze le vedi solo tu. I professionisti attivi del tuo team vedono i piani che attivi."
              : status === "active"
                ? "Il piano è attivo: l'atleta vedrà subito le modifiche."
                : "L'atleta vedrà il piano solo quando lo attiverai."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-6 py-2">{children}</div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>Annulla</Button>
          <Button onClick={submit} disabled={mutation.isPending}>
            {mutation.isPending ? "Salvataggio..." : "Salva"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
