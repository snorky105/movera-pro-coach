import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { PlanActions, PlanCard } from "@/components/plans/PlanCard";
import { WorkoutPlanEditor } from "@/components/plans/WorkoutPlanEditor";
import { WorkoutPlanView } from "@/components/plans/WorkoutPlanView";
import { SetLogger } from "@/components/SetLogger";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlanAccess } from "@/hooks/usePlanAccess";
import { useToday } from "@/hooks/useToday";
import { addDays, formatDate } from "@/lib/dates";
import { activeFirst, fetchWorkoutPlans, plansKey, type WorkoutPlan } from "@/lib/plans";
import { describeSets, fetchSetLogs, lastSession, setLogsKey } from "@/lib/setLogs";

/** Schede di un atleta. `editable` solo per il coach; l'atleta gestisce le proprie e registra le serie. */
export function WorkoutPlans({ athleteId, editable = false }: { athleteId: string; editable?: boolean }) {
  const [editing, setEditing] = useState<WorkoutPlan | "new" | null>(null);
  const access = usePlanAccess("workout_plans", athleteId, editable);
  const today = useToday();
  const since = addDays(today, -60);
  const { data, isPending, error } = useQuery({
    queryKey: plansKey("workout_plans", athleteId),
    queryFn: () => fetchWorkoutPlans(athleteId),
  });
  const logs = useQuery({
    queryKey: [...setLogsKey(athleteId), since],
    queryFn: () => fetchSetLogs(athleteId, since),
  });

  if (error) return <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>;
  if (isPending || (access.own && logs.isPending)) return <Skeleton className="h-60" />;
  const plans = activeFirst(access.visible(data));

  return (
    <div className="space-y-5">
      {access.canCreate && (
        <div className="flex justify-end">
          <Button className="gap-1.5" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Nuova scheda
          </Button>
        </div>
      )}
      {logs.error && <p className="text-sm text-destructive">Serie eseguite non disponibili: {logs.error.message}</p>}
      {plans.length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {access.canCreate
            ? "Nessuna scheda. Creane una: resterà in bozza finché non la attivi."
            : "Nessuna scheda attiva."}
        </p>
      )}
      {plans.map((p) => (
        <PlanCard
          key={p.id}
          plan={p}
          own={access.own}
          actions={
            <PlanActions table="workout_plans" plan={p} athleteId={athleteId} access={access} onEdit={() => setEditing(p)} />
          }
        >
          <WorkoutPlanView
            plan={p}
            renderExercise={(e) => {
              if (access.own && p.status === "active" && logs.data)
                return <SetLogger key={today} athleteId={athleteId} exercise={e} logs={logs.data} today={today} />;
              const sets = lastSession(logs.data ?? [], e.id);
              return (
                sets.length > 0 && (
                  <p className="text-xs text-primary mt-1">
                    Eseguito il {formatDate(sets[0].log_date)}: {describeSets(sets)}
                  </p>
                )
              );
            }}
          />
        </PlanCard>
      ))}
      {editing && (
        <WorkoutPlanEditor
          athleteId={athleteId}
          plan={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
