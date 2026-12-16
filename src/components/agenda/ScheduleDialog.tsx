import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AthleteSelect } from "@/components/agenda/AthleteSelect";
import { PlanSelect, useActivePlans } from "@/components/agenda/PlanSelect";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { LinkedAthlete } from "@/hooks/useLinkedAthletes";
import { useToday } from "@/hooks/useToday";
import { toast } from "@/hooks/use-toast";
import { CALENDAR_KEY, expandPattern, REST, scheduleWorkouts, WHOLE_PLAN, type WeekPattern } from "@/lib/agenda";
import { addDays } from "@/lib/dates";
import { DAY_LABELS } from "@/lib/plans";

const MAX_DAYS = 366; // stesso limite di schedule_workouts()

/** Ripete una settimana tipo della scheda per tutto il periodo scelto. */
export function ScheduleDialog({ athleteId: initial, athletes, onClose }: {
  athleteId: string;
  athletes?: LinkedAthlete[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const today = useToday();
  const [athleteId, setAthleteId] = useState(initial);
  const [chosen, setChosen] = useState("");
  const [pattern, setPattern] = useState<WeekPattern>({});
  const [dates, setDates] = useState<{ from?: string; to?: string }>({});
  const active = useActivePlans(athleteId);
  const plan = active.plans.find((p) => p.id === chosen) ?? active.plans[0];

  // Finché non si toccano le date, valgono quelle della scheda (da oggi in poi) o quattro settimane.
  const from = dates.from ?? (plan?.start_date && plan.start_date > today ? plan.start_date : today);
  const to = dates.to ?? (plan?.end_date && plan.end_date >= from ? plan.end_date : from && addDays(from, 27));
  const reset = () => { setPattern({}); setDates({}); };

  const save = useMutation({
    mutationFn: (items: ReturnType<typeof expandPattern>) => scheduleWorkouts(athleteId, plan.id, from, to, items),
    onSuccess: (_d, items) => {
      toast({
        title: items.length === 0 ? "Giorni tolti dal calendario"
          : items.length === 1 ? "1 allenamento in calendario" : `${items.length} allenamenti in calendario`,
      });
      queryClient.invalidateQueries({ queryKey: CALENDAR_KEY });
      onClose();
    },
    onError: (e) => toast({ title: "Programma non salvato", description: e.message, variant: "destructive" }),
  });

  const problem = !from || !to ? "Indica inizio e fine del periodo."
    : to < from ? "La data di fine precede quella di inizio."
    : from < today ? "Il periodo può partire da oggi in poi."
    : to > addDays(from, MAX_DAYS) ? "Il periodo può durare al massimo un anno." : null;
  const run = (clear: boolean) => {
    const items = clear || problem ? [] : expandPattern(pattern, from, to);
    const issue = problem ?? (!clear && !items.length ? "Scegli almeno un giorno di allenamento nel periodo." : null);
    if (issue) toast({ title: "Controlla i dati", description: issue, variant: "destructive" });
    else save.mutate(items);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Programma la settimana</DialogTitle>
          <DialogDescription>
            La settimana si ripete per tutto il periodo e sostituisce i giorni già in calendario per la stessa scheda.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); run(false); }} noValidate className="space-y-4">
          {athletes && (
            <AthleteSelect athletes={athletes} value={athleteId} onChange={(id) => { setAthleteId(id); setChosen(""); reset(); }} />
          )}
          {athleteId && (
            <PlanSelect query={active} own={!athletes} value={plan?.id ?? ""} onChange={(id) => { setChosen(id); reset(); }} />
          )}
          {plan && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Dal" type="date" min={today} value={from} onChange={(v) => setDates({ from: v, to })} />
                <Field label="Al" type="date" min={from} value={to} onChange={(v) => setDates({ from, to: v })} />
              </div>
              <div className="space-y-2">
                {DAY_LABELS.map((label, i) => (
                  <div key={label} className="grid grid-cols-[6rem_1fr] items-center gap-3">
                    <span className="text-sm">{label}</span>
                    <Select value={pattern[i] ?? REST} onValueChange={(v) => setPattern((p) => ({ ...p, [i]: v }))}>
                      <SelectTrigger aria-label={label} className="min-w-0"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={REST}>Riposo</SelectItem>
                        {plan.blocks.map((b) => <SelectItem key={b.id} value={b.id}>{b.title}</SelectItem>)}
                        <SelectItem value={WHOLE_PLAN}>Scheda intera</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            {plan && (
              <ConfirmButton
                variant="ghost"
                className="sm:mr-auto"
                disabled={save.isPending || !!problem}
                title="Svuotare il periodo?"
                description={`I giorni in calendario per "${plan.title}" nel periodo scelto verranno tolti.`}
                confirmLabel="Svuota"
                onConfirm={() => run(true)}
              >
                Svuota periodo
              </ConfirmButton>
            )}
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Annulla</Button>
            <Button type="submit" disabled={!plan || save.isPending}>{save.isPending ? "Salvataggio..." : "Programma"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
