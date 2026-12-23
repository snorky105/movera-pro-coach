import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import {
  buildCycle, cyclesKey, MAX_MESO, MAX_WEEKS, newMeso, PHASES, presetWeeks, saveCycle, weekForms,
  type CycleForm, type Macrocycle, type MesoForm, type Phase, type WeekForm,
} from "@/lib/cycles";
import { addDays, formatDate } from "@/lib/dates";
import { count } from "@/lib/numbers";
import { STATUS_LABELS, type WorkoutPlan } from "@/lib/plans";
import { mondayOf } from "@/lib/training";
import { moveItem } from "@/lib/workoutForm";

const SELECT = "h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base md:text-sm";

type Props = {
  athleteId: string;
  /** Assente se è nuovo. */
  id?: string;
  initial: CycleForm;
  plans: WorkoutPlan[];
  /** Gli altri macrocicli dell'atleta: non si possono sovrapporre. */
  others: Macrocycle[];
  onClose: () => void;
};

export function CycleEditor({ athleteId, id, initial, plans, others, onClose }: Props) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<CycleForm>) => setForm((prev) => ({ ...prev, ...patch }));
  const setMeso = (at: number, patch: Partial<MesoForm>) =>
    setForm((prev) => ({ ...prev, mesocycles: prev.mesocycles.map((m, i) => (i === at ? { ...m, ...patch } : m)) }));

  const save = useMutation({
    mutationFn: (cycle: Omit<Macrocycle, "id">) => saveCycle(athleteId, id, cycle),
    onSuccess: () => {
      toast({ title: "Macrociclo salvato", description: "L'atleta vede la settimana in corso nelle sue schede." });
      onClose();
    },
    onError: (e) => toast({ title: "Macrociclo non salvato", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: cyclesKey(athleteId) }),
  });

  const weeks = form.mesocycles.reduce((n, m) => n + m.weeks.length, 0);
  const start = form.start_date && mondayOf(form.start_date);
  const last = form.mesocycles.at(-1);

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="max-h-[94dvh] max-w-3xl overflow-y-auto" onInteractOutside={(e) => e.preventDefault()}>
        <form
          noValidate
          className="min-w-0 space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            const built = buildCycle(form, others);
            setError(built.error ?? null);
            if (built.cycle) save.mutate(built.cycle);
          }}
        >
          <DialogHeader>
            <DialogTitle>{id ? "Modifica macrociclo" : "Nuovo macrociclo"}</DialogTitle>
            <DialogDescription>
              Un macrociclo è fatto di mesocicli. Per ogni settimana scegli quante serie fare rispetto alla scheda: 100% è la scheda com'è scritta.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Titolo" value={form.title} maxLength={120} placeholder="Massa invernale" onChange={(title) => set({ title })} />
            <Field label="Inizio" type="date" value={form.start_date} onChange={(start_date) => set({ start_date })} />
            <Field className="sm:col-span-2" label="Obiettivo (facoltativo)" value={form.goal} maxLength={500} onChange={(goal) => set({ goal })} />
          </div>
          {start && weeks > 0 && (
            <p className="text-sm">
              <strong>{count(weeks, "settimana", "settimane")}</strong>, da lunedì {formatDate(start, "d MMMM")} a domenica {formatDate(addDays(start, weeks * 7 - 1), "d MMMM yyyy")}.
            </p>
          )}

          <ol className="space-y-6">
            {form.mesocycles.map((m, i) => (
              <MesoFields
                key={m.id}
                meso={m}
                number={i + 1}
                plans={plans}
                onChange={(patch) => setMeso(i, patch)}
                actions={
                  <>
                    <IconButton label={`Sposta su ${m.title}`} disabled={i === 0} onClick={() => set({ mesocycles: moveItem(form.mesocycles, i, i - 1) })}><ArrowUp /></IconButton>
                    <IconButton label={`Sposta giù ${m.title}`} disabled={i === form.mesocycles.length - 1} onClick={() => set({ mesocycles: moveItem(form.mesocycles, i, i + 1) })}><ArrowDown /></IconButton>
                    <IconButton label={`Duplica ${m.title}`} disabled={form.mesocycles.length >= MAX_MESO} onClick={() => set({ mesocycles: form.mesocycles.flatMap((x) => (x === m ? [m, { ...m, id: crypto.randomUUID() }] : [x])) })}><Copy /></IconButton>
                    <IconButton label={`Togli ${m.title}`} disabled={form.mesocycles.length === 1} onClick={() => set({ mesocycles: form.mesocycles.filter((x) => x !== m) })}><Trash2 /></IconButton>
                  </>
                }
              />
            ))}
          </ol>
          <Button type="button" variant="outline" disabled={form.mesocycles.length >= MAX_MESO} onClick={() => set({ mesocycles: [...form.mesocycles, newMeso("accumulo", 4, last?.plan_id)] })}>
            <Plus /> Aggiungi mesociclo
          </Button>

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Annulla</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Salvataggio..." : "Salva macrociclo"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const IconButton = ({ label, ...props }: { label: string } & React.ComponentProps<typeof Button>) => (
  <Button type="button" size="icon" variant="ghost" aria-label={label} title={label} {...props} />
);

function MesoFields({ meso, number, plans, onChange, actions }: {
  meso: MesoForm;
  number: number;
  plans: WorkoutPlan[];
  onChange: (patch: Partial<MesoForm>) => void;
  actions: React.ReactNode;
}) {
  const { phase, weeks } = meso;
  const setWeek = (at: number, patch: Partial<WeekForm>) => onChange({ weeks: weeks.map((w, i) => (i === at ? { ...w, ...patch } : w)) });
  const pickPhase = (next: Phase) =>
    onChange({
      phase: next,
      weeks: weekForms(presetWeeks(next, weeks.length)),
      // Un nome scritto a mano resta.
      ...(meso.title === PHASES[phase].label && { title: PHASES[next].label }),
    });
  const setLength = (n: number) =>
    onChange({ weeks: n < weeks.length ? weeks.slice(0, n) : [...weeks, ...Array.from({ length: n - weeks.length }, () => weeks[weeks.length - 1])] });

  return (
    <li className="space-y-4 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg font-bold">Mesociclo {number}</h3>
        <div className="flex">{actions}</div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1.5">
          <span className="text-xs font-medium">Fase</span>
          <select className={SELECT} value={phase} onChange={(e) => pickPhase(e.target.value as Phase)}>
            {(Object.keys(PHASES) as Phase[]).map((p) => <option key={p} value={p}>{PHASES[p].label}</option>)}
          </select>
          <span className="block text-xs text-muted-foreground">{PHASES[phase].hint} Cambiando fase le settimane si ricompilano.</span>
        </label>
        <Field label="Nome" value={meso.title} maxLength={80} onChange={(title) => onChange({ title })} />
        <label className="space-y-1.5">
          <span className="text-xs font-medium">Scheda</span>
          <select className={SELECT} value={meso.plan_id} onChange={(e) => onChange({ plan_id: e.target.value })}>
            <option value="">Nessuna, la scelgo dopo</option>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.title} ({STATUS_LABELS[p.status].toLowerCase()})</option>)}
          </select>
        </label>
        <label className="space-y-1.5">
          <span className="text-xs font-medium">Durata</span>
          <select className={SELECT} value={weeks.length} onChange={(e) => setLength(Number(e.target.value))}>
            {Array.from({ length: MAX_WEEKS }, (_, i) => <option key={i} value={i + 1}>{count(i + 1, "settimana", "settimane")}</option>)}
          </select>
        </label>
      </div>
      <div className="overflow-x-auto pb-1">
        <table className="text-sm">
          <thead>
            <tr>
              <td />
              {weeks.map((_, i) => <th key={i} scope="col" className="pb-1 text-center text-xs font-medium text-muted-foreground"><span className="sr-only">Settimana </span>{i + 1}</th>)}
            </tr>
          </thead>
          <tbody>
            {([["volume", "Serie, %"], ["rpe", "RPE"]] as const).map(([key, label]) => (
              <tr key={key}>
                <th scope="row" className="whitespace-nowrap py-1 pr-3 text-left text-xs font-medium">{label}</th>
                {weeks.map((w, i) => (
                  <td key={i} className="py-1 pr-1.5">
                    <Input
                      className="w-14 px-1 text-center tabular-nums"
                      inputMode="decimal"
                      aria-label={`${meso.title}, settimana ${i + 1}: ${label}`}
                      value={w[key]}
                      onChange={(e) => setWeek(i, { [key]: e.target.value })}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Field label="Nota per l'atleta (facoltativa)" value={meso.note} maxLength={500} onChange={(note) => onChange({ note })} />
    </li>
  );
}
