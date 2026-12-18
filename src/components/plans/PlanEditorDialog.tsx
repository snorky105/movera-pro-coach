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
import { toast } from "@/hooks/use-toast";

type Props<T> = {
  title: string;
  description: string;
  /** Elenco da ricaricare dopo il salvataggio. */
  queryKey: unknown[];
  /** Valida e restituisce i valori da salvare, oppure il messaggio d'errore. */
  build: () => { error?: string; value?: T };
  save: (value: T) => Promise<unknown>;
  onClose: () => void;
  children: React.ReactNode;
};

/** Cornice comune agli editor di schede, modelli e piani alimentari. */
export function PlanEditorDialog<T>({ title, description, queryKey, build, save, onClose, children }: Props<T>) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: () => {
      toast({ title: "Salvato" });
      queryClient.invalidateQueries({ queryKey });
      onClose();
    },
    onError: (e) => toast({ title: "Salvataggio non riuscito", description: e.message, variant: "destructive" }),
  });

  const submit = () => {
    const { error, value } = build();
    if (error) {
      toast({ title: "Controlla i dati", description: error, variant: "destructive" });
      return;
    }
    mutation.mutate(value);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      {/* Un clic fuori non deve far perdere il lavoro. */}
      <DialogContent
        className="max-w-4xl max-h-[92vh] overflow-y-auto"
        onInteractOutside={(e) => e.preventDefault()}
        // Esc chiude prima l'elenco dei suggerimenti, se è aperto.
        onEscapeKeyDown={(e) => e.target instanceof Element && e.target.matches('[role="combobox"][aria-expanded="true"]') && e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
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
