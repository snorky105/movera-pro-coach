import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/PageHeader";
import { PlanCard } from "@/components/plans/PlanCard";
import { WorkoutPlanView } from "@/components/plans/WorkoutPlanView";
import { SetLogger } from "@/components/SetLogger";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { useToday } from "@/hooks/useToday";
import { addDays } from "@/lib/dates";
import { fetchWorkoutPlans, plansKey } from "@/lib/plans";
import { fetchSetLogs, setLogsKey } from "@/lib/setLogs";

export default function AthleteWorkouts() {
  const { user } = useAuth();
  const today = useToday();
  const since = addDays(today, -60);
  const plans = useQuery({
    queryKey: plansKey("workout_plans", user?.id),
    queryFn: () => fetchWorkoutPlans(user!.id),
    enabled: !!user,
  });
  const logs = useQuery({
    queryKey: [...setLogsKey(user?.id), since],
    queryFn: () => fetchSetLogs(user!.id, since),
    enabled: !!user,
  });
  const error = plans.error ?? logs.error;
  const active = plans.data?.filter((p) => p.status === "active") ?? [];

  return (
    <div className="p-6 md:p-10 max-w-5xl mx-auto">
      <PageHeader
        eyebrow="Allenamento"
        title="Le mie schede"
        description="Segui la scheda del tuo coach e registra carichi e ripetizioni di oggi."
      />
      {error ? (
        <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>
      ) : !user || plans.isPending || logs.isPending ? (
        <Skeleton className="h-60" />
      ) : active.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Nessuna scheda attiva.</p>
      ) : (
        <div className="space-y-5">
          {active.map((p) => (
            <PlanCard key={p.id} plan={p}>
              <WorkoutPlanView
                plan={p}
                renderExercise={(e) => (
                  <SetLogger key={today} athleteId={user.id} exercise={e} logs={logs.data} today={today} />
                )}
              />
            </PlanCard>
          ))}
        </div>
      )}
    </div>
  );
}
