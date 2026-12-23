import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { useLinkedAthletes } from "@/hooks/useLinkedAthletes";
import { count } from "@/lib/numbers";
import { sendQuestionnaire, type QuestionnaireContent } from "@/lib/questionnaires";

/** Manda lo stesso questionario a uno o più atleti. */
export function SendDialog({ content, onClose }: { content: QuestionnaireContent; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { data, isPending, error, type } = useLinkedAthletes();
  const athletes = data?.athletes ?? [];
  const [chosen, setChosen] = useState<string[]>([]);
  const send = useMutation({
    mutationFn: async (ids: string[]) => {
      const failed: { id: string; why: string }[] = [];
      // Uno alla volta: un errore su un atleta non ferma gli altri.
      for (const id of ids) await sendQuestionnaire(id, type, content).catch((e: Error) => failed.push({ id, why: e.message }));
      return failed;
    },
    onSuccess: (failed, ids) => {
      queryClient.invalidateQueries({ queryKey: ["questionnaires"] });
      if (!failed.length) {
        toast({ title: `Questionario inviato a ${count(ids.length, "atleta", "atleti")}` });
        return onClose();
      }
      const name = (id: string) => athletes.find((a) => a.id === id)?.name ?? "Atleta";
      toast({ title: "Non inviato a tutti", description: failed.map((f) => `${name(f.id)}: ${f.why}`).join(" "), variant: "destructive" });
      setChosen(failed.map((f) => f.id));
    },
  });

  return (
    <Dialog open onOpenChange={(open) => !open && !send.isPending && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Invia "{content.title}"</DialogTitle>
          <DialogDescription>L'atleta riceve una notifica e lo compila dalla sua area. Le risposte le leggi nella sua scheda.</DialogDescription>
        </DialogHeader>
        {error ? (
          <p className="text-sm text-destructive">Errore caricamento atleti: {error.message}</p>
        ) : (
          <fieldset disabled={send.isPending}>
            <legend className="mb-2 text-xs font-medium">Atleti</legend>
            {!isPending && !athletes.length && <p className="text-sm text-muted-foreground">Non hai ancora atleti collegati.</p>}
            <div className="max-h-72 overflow-y-auto">
              {athletes.map((a) => (
                <label key={a.id} className="flex min-h-9 cursor-pointer items-center gap-2.5 py-1.5 text-sm">
                  <Checkbox checked={chosen.includes(a.id)} onCheckedChange={(on) => setChosen((p) => (on ? [...p, a.id] : p.filter((x) => x !== a.id)))} />
                  {a.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={send.isPending}>Annulla</Button>
          <Button onClick={() => send.mutate(chosen)} disabled={!chosen.length || send.isPending}>
            {send.isPending ? "Invio..." : "Invia questionario"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
