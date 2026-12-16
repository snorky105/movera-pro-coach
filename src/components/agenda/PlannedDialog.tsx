import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AthleteSelect } from "@/components/agenda/AthleteSelect";
import { PlanSelect, useActivePlans } from "@/components/agenda/PlanSelect";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { LinkedAthlete } from "@/hooks/useLinkedAthletes";
import { toast } from "@/hooks/use-toast";
import { CALENDAR_KEY, savePlanned, WHOLE_PLAN, type PlannedValues, type PlannedWorkout } from "@/lib/agenda";

/** Un singolo giorno di allenamento, nuovo o da spostare. `athletes` assente: l'atleta programma per sé. */
export function PlannedDialog({ athleteId: initial, athletes, day: initialDay, planned, onClose }: {
  athleteId: string;
  athletes?: LinkedAthlete[];
  day: string;
  planned?: PlannedWorkout;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [athleteId, setAthleteId] = useState(initial);
  const [chosen, setChosen] = useState(planned?.plan_id ?? "");
  const [block, setBlock] = useState(planned?.block_id ?? WHOLE_PLAN);
  const [day, setDay] = useState(planned?.day ?? initialDay);
  const [notes, setNotes] = useState(planned?.notes ?? "");
  const active = useActivePlans(athleteId);
  const plan = active.plans.find((p) => p.id === chosen) ?? (chosen ? undefined : active.plans[0]);

  const save = useMutation({
    mutationFn: (values: PlannedValues) => savePlanned(athleteId, planned?.id ?? null, values),
    onSuccess: () => {
      toast({ title: "Allenamento in calendario" });
      queryClient.invalidateQueries({ queryKey: CALENDAR_KEY });
      onClose();
    },
    onError: (e) => toast({ title: "Allenamento non salvato", description: e.message, variant: "destructive" }),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!plan || !day) {
      toast({ title: "Controlla i dati", description: plan ? "Scegli il giorno." : "Scegli una scheda attiva.", variant: "destructive" });
      return;
    }
    save.mutate({ plan_id: plan.id, block_id: block === WHOLE_PLAN ? null : block, day, notes: notes.trim() || null });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{planned ? "Modifica allenamento" : "Aggiungi allenamento"}</DialogTitle>
          <DialogDescription>Scegli il giorno e quale parte della scheda svolgere.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          {athletes && !planned && (
            <AthleteSelect
              athletes={athletes}
              value={athleteId}
              onChange={(id) => { setAthleteId(id); setChosen(""); setBlock(WHOLE_PLAN); }}
            />
          )}
          {athleteId && (
            <PlanSelect
              query={active}
              own={!athletes}
              value={plan?.id ?? ""}
              onChange={(id) => { setChosen(id); setBlock(WHOLE_PLAN); }}
            />
          )}
          {plan && (
            <div className="space-y-1.5">
              <Label htmlFor="agenda-block" className="text-xs">Allenamento</Label>
              <Select value={block} onValueChange={setBlock}>
                <SelectTrigger id="agenda-block"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={WHOLE_PLAN}>Scheda intera</SelectItem>
                  {plan.blocks.map((b) => <SelectItem key={b.id} value={b.id}>{b.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <Field label="Giorno" type="date" value={day} onChange={setDay} />
          <Field label="Nota (facoltativa)" value={notes} onChange={setNotes} maxLength={500} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Annulla</Button>
            <Button type="submit" disabled={save.isPending || !plan}>{save.isPending ? "Salvataggio..." : "Salva"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
