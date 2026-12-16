import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { useToday } from "@/hooks/useToday";
import {
  MEASURES,
  measurementsKey,
  saveMeasurement,
  type Measurement,
  type MeasureKey,
  type MeasurementValues,
} from "@/lib/measurements";
import { parseNumber, rangeError, toInput } from "@/lib/numbers";

type Props = {
  athleteId: string;
  /** Chi scrive è l'atleta stesso: solo lui decide la condivisione. */
  own: boolean;
  measurement?: Measurement;
  onClose: () => void;
};

export function MeasurementDialog({ athleteId, own, measurement, onClose }: Props) {
  const queryClient = useQueryClient();
  const today = useToday();
  const [date, setDate] = useState(measurement?.measured_at ?? today);
  const [form, setForm] = useState(
    () => Object.fromEntries(MEASURES.map((m) => [m.key, toInput(measurement?.[m.key])])) as Record<MeasureKey, string>,
  );
  const [notes, setNotes] = useState(measurement?.notes ?? "");
  const [shared, setShared] = useState(measurement?.shared ?? true);

  const save = useMutation({
    mutationFn: (values: MeasurementValues) => saveMeasurement(athleteId, measurement?.id, values),
    onSuccess: () => {
      toast({ title: "Misure salvate" });
      queryClient.invalidateQueries({ queryKey: measurementsKey(athleteId) });
      onClose();
    },
    onError: (e) => toast({ title: "Misure non salvate", description: e.message, variant: "destructive" }),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const values = Object.fromEntries(MEASURES.map((m) => [m.key, parseNumber(form[m.key])])) as Record<
      MeasureKey,
      number | null
    >;
    const problem = !date
      ? "Inserisci la data di rilevazione."
      : date > today
        ? "La data di rilevazione non può essere futura."
        : MEASURES.every((m) => values[m.key] === null)
          ? "Inserisci almeno una misura."
          : rangeError(MEASURES.map((m) => [values[m.key], m]));
    if (problem) {
      toast({ title: "Controlla i dati", description: problem, variant: "destructive" });
      return;
    }
    save.mutate({ ...values, measured_at: date, notes: notes.trim() || null, ...(own && { shared }) });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto" onInteractOutside={(e) => e.preventDefault()}>
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{measurement ? "Modifica misure" : "Nuove misure"}</DialogTitle>
            <DialogDescription>
              {own
                ? "Compila solo le misure che hai rilevato."
                : "Compila solo le misure rilevate. L'atleta le vedrà e potrà correggerle o smettere di condividerle."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 py-5">
            <Field label="Data rilevazione" type="date" max={today} value={date} onChange={setDate} />
            {MEASURES.map((m) => (
              <Field
                key={m.key}
                label={m.label}
                inputMode="decimal"
                autoComplete="off"
                value={form[m.key]}
                onChange={(v) => setForm((prev) => ({ ...prev, [m.key]: v }))}
              />
            ))}
            <div className="col-span-2 sm:col-span-3 space-y-1.5">
              <Label htmlFor="measure-notes" className="text-xs">Note</Label>
              <Textarea id="measure-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            {own && (
              <div className="col-span-2 sm:col-span-3 flex items-center gap-3">
                <Switch id="measure-shared" checked={shared} onCheckedChange={setShared} />
                <Label htmlFor="measure-shared" className="font-normal">Condividi con il mio team</Label>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Annulla</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Salvataggio..." : "Salva misure"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
