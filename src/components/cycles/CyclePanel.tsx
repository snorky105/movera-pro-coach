import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { CycleEditor } from "@/components/cycles/CycleEditor";
import { CycleTimeline } from "@/components/cycles/CycleTimeline";
import { CycleVolumeTable } from "@/components/cycles/CycleVolumeTable";
import { VolumeSettingsDialog } from "@/components/cycles/VolumeSettingsDialog";
import { LoadError } from "@/components/LoadError";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import { useToday } from "@/hooks/useToday";
import {
  copyCycle, currentCycle, cycleForm, cyclesKey, deleteCycle, fetchCycles, lastDay, newCycle, weekAt, weeksOf,
  type CycleForm, type CycleWeek, type Macrocycle,
} from "@/lib/cycles";
import { addDays, formatDate } from "@/lib/dates";
import { count, formatNumber } from "@/lib/numbers";
import { fetchWorkoutPlans, plansKey, type WorkoutPlan } from "@/lib/plans";
import { mondayOf } from "@/lib/training";

/** Es. "Serie all'80%, RPE 7". */
export const weekText = (w: CycleWeek) =>
  [w.volume === 100 ? "Serie come da scheda" : `Serie al ${formatNumber(w.volume)}% della scheda`, w.rpe !== null && `RPE ${formatNumber(w.rpe)}`].filter(Boolean).join(", ");

/** Macrocicli di un atleta. `editable` solo per il coach che lo segue. */
export function CyclePanel({ athleteId, editable = false }: { athleteId: string; editable?: boolean }) {
  const today = useToday();
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id?: string; initial: CycleForm } | null>(null);
  const cycles = useQuery({ queryKey: cyclesKey(athleteId), queryFn: () => fetchCycles(athleteId) });
  const plans = useQuery({ queryKey: plansKey("workout_plans", athleteId), queryFn: () => fetchWorkoutPlans(athleteId) });
  const error = cycles.error ?? plans.error;
  if (error) return <LoadError error={error} />;
  if (!cycles.data || !plans.data) return <Skeleton className="h-60" />;

  // Le schede che l'atleta si è scritto da solo non sono del coach.
  const choices = plans.data.filter((p) => p.owner === "professional" && p.status !== "archived");
  const shown = cycles.data.find((c) => c.id === picked) ?? currentCycle(cycles.data, today);
  const active = choices.find((p) => p.status === "active");
  const create = () => setEditing({ initial: newCycle(nextStart(cycles.data, today), active?.id) });

  return (
    <div className="space-y-5">
      {editable && (
        <div className="flex flex-wrap justify-end gap-2">
          <VolumeSettingsDialog />
          <Button onClick={create}><Plus /> Nuovo macrociclo</Button>
        </div>
      )}
      {cycles.data.length > 1 && shown && (
        <label className="flex flex-wrap items-center gap-2 text-sm">
          Macrociclo
          <select className="h-10 min-w-0 max-w-full rounded-md border border-input bg-background px-3 text-base md:text-sm" value={shown.id} onChange={(e) => setPicked(e.target.value)}>
            {cycles.data.map((c) => <option key={c.id} value={c.id}>{c.title}, dal {formatDate(c.start_date)}</option>)}
          </select>
        </label>
      )}
      {!shown ? (
        <p className="mx-auto max-w-md py-10 text-center text-sm text-muted-foreground">
          {editable
            ? "Nessun macrociclo. Dividi la stagione in mesocicli, collega una scheda a ognuno e decidi quante serie fare ogni settimana."
            : "Nessun macrociclo programmato."}
        </p>
      ) : (
        <CycleCard
          key={shown.id}
          athleteId={athleteId}
          cycle={shown}
          plans={plans.data}
          today={today}
          editable={editable}
          onEdit={() => setEditing({ id: shown.id, initial: cycleForm(shown) })}
          onCopy={() => setEditing({ initial: { ...copyCycle(shown), start_date: nextStart(cycles.data, today) } })}
        />
      )}
      {editing && (
        <CycleEditor
          athleteId={athleteId}
          {...editing}
          // Anche archiviate, se un mesociclo le usa già: altrimenti il collegamento sembrerebbe sparito.
          plans={plans.data.filter((p) => choices.includes(p) || editing.initial.mesocycles.some((m) => m.plan_id === p.id))}
          others={cycles.data.filter((c) => c.id !== editing.id)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

/** Il primo lunedì libero, da questa settimana in poi. */
function nextStart(cycles: Macrocycle[], today: string) {
  const free = cycles.map((c) => addDays(lastDay(c), 1));
  return [mondayOf(today), ...free].sort().at(-1)!;
}

function CycleCard({ athleteId, cycle, plans, today, editable, onEdit, onCopy }: {
  athleteId: string;
  cycle: Macrocycle;
  plans: WorkoutPlan[];
  today: string;
  editable: boolean;
  onEdit: () => void;
  onCopy: () => void;
}) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () => deleteCycle(cycle.id),
    onSuccess: () => toast({ title: "Macrociclo eliminato" }),
    onError: (e) => toast({ title: "Macrociclo non eliminato", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: cyclesKey(athleteId) }),
  });
  const monday = mondayOf(today);
  const weeks = weeksOf(cycle);
  const now = weekAt([cycle], today);
  const plan = now && plans.find((p) => p.id === now.meso.plan_id);

  return (
    <Card className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-bold break-words">{cycle.title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {count(weeks.length, "settimana", "settimane")}, dal {formatDate(weeks[0].monday, "d MMM")} al {formatDate(lastDay(cycle))}
          </p>
          {cycle.goal && <p className="mt-2 max-w-prose text-sm">{cycle.goal}</p>}
        </div>
        {editable && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={onEdit}>Modifica</Button>
            <Button size="sm" variant="ghost" onClick={onCopy}>Duplica</Button>
            <ConfirmButton
              size="sm"
              variant="ghost"
              disabled={remove.isPending}
              title="Eliminare il macrociclo?"
              description={`"${cycle.title}" sparisce anche per l'atleta. Le schede e le serie registrate restano.`}
              confirmLabel="Elimina"
              onConfirm={() => remove.mutate()}
            >
              Elimina
            </ConfirmButton>
          </div>
        )}
      </div>

      {now && (
        <div className="rounded-md bg-primary-soft px-4 py-3 text-sm">
          <p className="font-semibold">Questa settimana: {now.meso.title}, {now.inMeso} di {now.meso.weeks.length}</p>
          <p className="mt-0.5">{weekText(now)}{plan && `. Scheda: ${plan.title}`}</p>
          {editable && plan && plan.status !== "active" && <p className="mt-1">La scheda non è attiva: l'atleta la vede solo dopo che l'hai attivata.</p>}
          {editable && !plan && <p className="mt-1">Nessuna scheda collegata: l'atleta vede la fase, ma le serie non cambiano.</p>}
        </div>
      )}

      <section aria-label="Settimane">
        <h3 className="mb-3 text-sm font-medium">Volume per settimana, in % della scheda</h3>
        <CycleTimeline cycle={cycle} monday={monday} />
        {cycle.mesocycles.some((m) => m.note) && (
          <ul className="mt-4 space-y-1 text-sm">
            {cycle.mesocycles.filter((m) => m.note).map((m) => <li key={m.id}><strong>{m.title}:</strong> {m.note}</li>)}
          </ul>
        )}
      </section>

      <section aria-label="Serie per muscolo">
        <h3 className="mb-3 text-sm font-medium">Serie per muscolo</h3>
        <CycleVolumeTable athleteId={athleteId} cycle={cycle} plans={plans} monday={monday} />
      </section>
    </Card>
  );
}
