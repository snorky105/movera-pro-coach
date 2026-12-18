import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLinkedAthletes } from "@/hooks/useLinkedAthletes";
import { toast } from "@/hooks/use-toast";
import type { PlanTable } from "@/lib/plans";
import type { AssignOptions, AssignOutcome } from "@/lib/templates";

const WORDS = {
  workout_plans: {
    done: "Scheda assegnata", failed: "Non assegnata a", draft: "Creata ma rimasta in bozza per", fix: "Attivala dalle sue schede.",
    activate: "Attiva subito: gli atleti la vedono appena assegnata",
  },
  nutrition_plans: {
    done: "Piano assegnato", failed: "Non assegnato a", draft: "Creato ma rimasto in bozza per", fix: "Attivalo dai suoi piani.",
    activate: "Attiva subito: gli atleti lo vedono appena assegnato",
  },
} satisfies Record<PlanTable, unknown>;

/** Crea una scheda o un piano dal modello per ognuno degli atleti scelti. */
export function AssignTemplateDialog({ table, title, assign: assignTo, onClose }: {
  table: PlanTable;
  /** Titolo del modello. */
  title: string;
  assign: (athleteId: string, options: AssignOptions) => Promise<AssignOutcome>;
  onClose: () => void;
}) {
  const words = WORDS[table];
  const queryClient = useQueryClient();
  const { data, isPending, error } = useLinkedAthletes();
  const athletes = data?.athletes ?? [];
  const [chosen, setChosen] = useState<string[]>([]);
  const [activate, setActivate] = useState(false);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const nameOf = (id: string) => athletes.find((a) => a.id === id)?.name ?? "Atleta";

  const assign = useMutation({
    mutationFn: async (ids: string[]) => {
      const out: { id: string; outcome: AssignOutcome }[] = [];
      // Uno alla volta: un errore su un atleta non ferma gli altri.
      for (const id of ids)
        out.push({
          id,
          outcome: await assignTo(id, { start_date: start || null, end_date: end || null, activate }),
        });
      return out;
    },
    onSuccess: (results) => {
      queryClient.invalidateQueries({ queryKey: [table] });
      const names = (o: AssignOutcome) => results.filter((r) => r.outcome === o).map((r) => nameOf(r.id)).join(", ");
      const failed = results.filter((r) => r.outcome === "failed").map((r) => r.id);
      const problems = [
        failed.length && `${words.failed}: ${names("failed")}. Puoi riprovare.`,
        names("draft") && `${words.draft}: ${names("draft")}. ${words.fix}`,
      ].filter(Boolean);
      if (problems.length)
        toast({ title: "Assegnazione incompleta", description: problems.join(" "), variant: "destructive" });
      else toast({ title: results.length === 1 ? words.done : `${words.done} a ${results.length} atleti` });
      // Restano scelti solo quelli da riprovare, così gli altri non la ricevono due volte.
      setChosen(failed);
      if (!failed.length) onClose();
    },
  });

  const submit = () => {
    if (start && end && end < start) {
      toast({ title: "Controlla i dati", description: "La data di fine precede quella di inizio.", variant: "destructive" });
      return;
    }
    assign.mutate(chosen);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !assign.isPending && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Assegna "{title}"</DialogTitle>
          <DialogDescription>
            Ogni atleta riceve la propria copia, che puoi poi adattare senza cambiare il modello.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <p className="text-sm text-destructive">Errore caricamento atleti: {error.message}</p>
        ) : (
          <fieldset className="space-y-1" disabled={assign.isPending}>
            <legend className="text-xs font-medium mb-2">Atleti</legend>
            {!isPending && !athletes.length && (
              <p className="text-sm text-muted-foreground">Non hai ancora atleti collegati.</p>
            )}
            <div className="max-h-60 overflow-y-auto">
              {athletes.map((a) => (
                <label key={a.id} className="flex items-center gap-2.5 py-1.5 text-sm cursor-pointer">
                  <Checkbox
                    checked={chosen.includes(a.id)}
                    onCheckedChange={(on) => setChosen((p) => (on ? [...p, a.id] : p.filter((x) => x !== a.id)))}
                  />
                  {a.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Inizio" type="date" value={start} onChange={setStart} />
          <Field label="Fine" type="date" value={end} onChange={setEnd} />
        </div>
        <label className="flex items-center gap-2.5 text-sm cursor-pointer">
          <Checkbox checked={activate} onCheckedChange={(on) => setActivate(on === true)} />
          {words.activate}
        </label>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={assign.isPending}>Annulla</Button>
          <Button onClick={submit} disabled={!chosen.length || assign.isPending}>
            {assign.isPending ? "Assegnazione..." : `Assegna${chosen.length ? ` (${chosen.length})` : ""}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
