import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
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

  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-medium break-words">{athleteName && `${athleteName}: `}{plannedTitle(planned)}</p>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
        {planned.notes && <p className="text-sm text-muted-foreground mt-1 break-words">{planned.notes}</p>}
      </div>
      {plan && (
        <details className="group" open={!athleteName}>
          <summary className="text-sm text-primary cursor-pointer">Esercizi</summary>
          <div className="mt-3">
            <WorkoutPlanView plan={{ blocks: plan.blocks.filter((b) => !planned.block_id || b.id === planned.block_id) }} />
          </div>
        </details>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={state === "today" && !athleteName ? "default" : "outline"} asChild>
          <Link to={to}>{athleteName ? "Apri atleta" : state === "today" ? "Registra allenamento" : "Apri scheda"}</Link>
        </Button>
        {canManage && (
          <>
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>Modifica</Button>
            <ConfirmButton
              size="sm"
              variant="ghost"
              disabled={remove.isPending}
              title="Togliere l'allenamento?"
              description="Verrà tolto solo da questo giorno. La scheda e le serie registrate restano."
              confirmLabel="Togli"
              onConfirm={() => remove.mutate()}
            >
              Togli
            </ConfirmButton>
          </>
        )}
      </div>
      {editing && (
        <PlannedDialog athleteId={planned.athlete_id} day={planned.day} planned={planned} onClose={() => setEditing(false)} />
      )}
    </div>
  );
}
