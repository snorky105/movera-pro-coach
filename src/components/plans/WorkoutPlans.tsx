import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { PlanCard, PlanStatusActions } from "@/components/plans/PlanCard";
import { WorkoutPlanEditor } from "@/components/plans/WorkoutPlanEditor";
import { WorkoutPlanView } from "@/components/plans/WorkoutPlanView";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToday } from "@/hooks/useToday";
import { addDays, formatDate } from "@/lib/dates";
import { fetchWorkoutPlans, plansKey, type WorkoutPlan } from "@/lib/plans";
import { describeSets, fetchSetLogs, lastSession, setLogsKey } from "@/lib/setLogs";

/**
 * Schede di un atleta viste da un professionista. `editable` solo per il coach;
 * in sola lettura si vedono soltanto quelle attive.
 */
export function WorkoutPlans({ athleteId, editable = false }: { athleteId: string; editable?: boolean }) {
  const [editing, setEditing] = useState<WorkoutPlan | "new" | null>(null);
  const since = addDays(useToday(), -60);
  const { data, isPending, error } = useQuery({
    queryKey: plansKey("workout_plans", athleteId),
    queryFn: () => fetchWorkoutPlans(athleteId),
  });
  const logs = useQuery({
    queryKey: [...setLogsKey(athleteId), since],
    queryFn: () => fetchSetLogs(athleteId, since),
  });

  if (error) return <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>;
  if (isPending) return <Skeleton className="h-60" />;
  const plans = editable ? data : data.filter((p) => p.status === "active");

  return (
    <div className="space-y-5">
      {editable && (
        <div className="flex justify-end">
          <Button className="gap-1.5" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Nuova scheda
          </Button>
        </div>
      )}
      {logs.error && <p className="text-sm text-destructive">Serie eseguite non disponibili: {logs.error.message}</p>}
      {plans.length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {editable ? "Nessuna scheda. Creane una: resterà in bozza finché non la attivi." : "Nessuna scheda attiva."}
        </p>
      )}
      {plans.map((p) => (
        <PlanCard
          key={p.id}
          plan={p}
          actions={
            editable && (
              <>
                <Button size="sm" variant="outline" onClick={() => setEditing(p)}>Modifica</Button>
                <PlanStatusActions table="workout_plans" plan={p} athleteId={athleteId} />
              </>
            )
          }
        >
          <WorkoutPlanView
            plan={p}
            renderExercise={(e) => {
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
