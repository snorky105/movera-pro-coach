import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { PlannedDialog } from "@/components/agenda/PlannedDialog";
import { useActivePlans } from "@/components/agenda/PlanSelect";
import { ConfirmButton } from "@/components/ConfirmButton";
import { WorkoutPlanView } from "@/components/plans/WorkoutPlanView";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { CALENDAR_KEY, deletePlanned, plannedTitle, type PlannedWorkout } from "@/lib/agenda";

/** Allenamento programmato nel dettaglio del giorno, con gli esercizi da svolgere. */
export function PlannedItem({ planned, athleteName, state, canManage, to }: {
  planned: PlannedWorkout;
  /** Assente se è l'atleta a guardare il proprio calendario. */
  athleteName?: string;
  state: "done" | "missed" | "today" | "future";
  canManage: boolean;
  to: string;
}) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const { plans } = useActivePlans(planned.athlete_id);
  const plan = plans.find((p) => p.id === planned.plan_id);
  const remove = useMutation({
    mutationFn: () => deletePlanned(planned.id),
    onError: (e) => toast({ title: "Allenamento non tolto", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: CALENDAR_KEY }),
  });
  const note = { done: "Serie registrate in questo giorno", missed: "Nessuna serie registrata", today: "Da fare oggi", future: null }[state];

  const manage = canManage && (
    <span className="flex shrink-0">
      <Button size="icon" variant="ghost" className="h-9 w-9" aria-label={athleteName ? `Modifica: ${athleteName}` : "Modifica"} title="Modifica" onClick={() => setEditing(true)}>
        <Pencil />
      </Button>
      <ConfirmButton
        size="icon"
        variant="ghost"
        className="h-9 w-9"
        aria-label={athleteName ? `Togli: ${athleteName}` : "Togli"}
        disabled={remove.isPending}
        title="Togliere l'allenamento?"
        description="Verrà tolto solo da questo giorno. La scheda e le serie registrate restano."
        confirmLabel="Togli"
        onConfirm={() => remove.mutate()}
      >
        <Trash2 />
      </ConfirmButton>
    </span>
  );

  return (
    <div className="space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {athleteName ? (
            <p className="break-words text-sm">
              <Link to={to} className="font-semibold hover:underline">{athleteName}</Link>: {plannedTitle(planned)}
            </p>
          ) : (
            <p className="break-words text-sm font-semibold">{plannedTitle(planned)}</p>
          )}
          {note && <p className="text-xs text-muted-foreground">{note}</p>}
          {planned.notes && <p className="mt-1 break-words text-sm text-muted-foreground">{planned.notes}</p>}
        </div>
        {manage}
      </div>
      {!athleteName && (
        <Button size="sm" variant={state === "today" ? "default" : "outline"} asChild>
          <Link to={to}>{state === "today" ? "Registra allenamento" : "Apri scheda"}</Link>
        </Button>
      )}
      {plan && (
        <details className="group" open={!athleteName}>
          <summary className="cursor-pointer text-sm text-primary">Esercizi</summary>
          <div className="mt-3">
            <WorkoutPlanView plan={{ blocks: plan.blocks.filter((b) => !planned.block_id || b.id === planned.block_id) }} />
          </div>
        </details>
      )}
      {editing && (
        <PlannedDialog athleteId={planned.athlete_id} day={planned.day} planned={planned} onClose={() => setEditing(false)} />
      )}
    </div>
  );
}
