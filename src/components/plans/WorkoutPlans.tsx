import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { PlanActions, PlanCard } from "@/components/plans/PlanCard";
import { TemplatePicker } from "@/components/plans/TemplatePicker";
import { WorkoutPlanEditor, type PlanSource } from "@/components/plans/WorkoutPlanEditor";
import { WorkoutPlanView } from "@/components/plans/WorkoutPlanView";
import { RestTimer } from "@/components/RestTimer";
import { SetLogger } from "@/components/SetLogger";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { usePlanAccess } from "@/hooks/usePlanAccess";
import { useSports } from "@/hooks/useSports";
import { useToday } from "@/hooks/useToday";
import { toast } from "@/hooks/use-toast";
import { addDays, formatDate } from "@/lib/dates";
import { activeFirst, fetchWorkoutPlans, plansKey, type WorkoutPlan } from "@/lib/plans";
import { describeSets, fetchSetLogs, lastSession, setLogsKey } from "@/lib/setLogs";
import { startRest, type Rest } from "@/lib/rest";
import { fetchTemplates, saveTemplate, templatesKey } from "@/lib/templates";

/** Schede di un atleta. `editable` solo per il coach; l'atleta gestisce le proprie e registra le serie. */
export function WorkoutPlans({ athleteId, editable = false, activeOnly = false }: {
  athleteId: string;
  editable?: boolean;
  /** Solo le schede in corso, per la panoramica. */
  activeOnly?: boolean;
}) {
  const [editing, setEditing] = useState<{ plan?: WorkoutPlan; from?: PlanSource } | null>(null);
  const [rest, setRest] = useState<Rest | null>(null);
  const access = usePlanAccess("workout_plans", athleteId, editable);
  // I modelli sono del coach: l'atleta gestisce solo le proprie schede.
  const withTemplates = access.canCreate && !access.own;
  const { user } = useAuth();
  const { nameOf } = useSports();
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
  const plans = activeFirst(access.visible(data)).filter((p) => !activeOnly || p.status === "active");

  return (
    <div className="space-y-5">
      {access.canCreate && (
        <div className="flex flex-wrap justify-end gap-2">
          {withTemplates && (
            <TemplatePicker
              queryKey={templatesKey(user?.id)}
              queryFn={fetchTemplates}
              hint={(t) => t.sport && nameOf(t.sport)}
              empty={
                <>
                  Nessun modello. Creane uno in <Link className="underline" to="/app/coach/modelli">Modelli di scheda</Link>{" "}
                  oppure usa "Salva come modello" su una scheda esistente.
                </>
              }
              onPick={(from) => setEditing({ from })}
            />
          )}
          <Button className="gap-1.5" onClick={() => setEditing({})}>
            <Plus className="h-4 w-4" /> Nuova scheda
          </Button>
        </div>
      )}
      {logs.error && <p className="text-sm text-destructive">Serie eseguite non disponibili: {logs.error.message}</p>}
      {plans.length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {activeOnly
            ? "Nessuna scheda attiva. Bozze e schede archiviate sono in Allenamento."
            : access.canCreate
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
            <>
              <PlanActions
                table="workout_plans"
                plan={p}
                athleteId={athleteId}
                access={access}
                onEdit={() => setEditing({ plan: p })}
              />
              {access.canEdit(p) && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setEditing({ from: { ...p, title: `${p.title.slice(0, 112)} (copia)` } })}
                >
                  Duplica
                </Button>
              )}
              {withTemplates && access.canEdit(p) && <SaveAsTemplate plan={p} />}
            </>
          }
        >
          <WorkoutPlanView
            plan={p}
            volume
            renderExercise={(e, position, group) => {
              if (access.own && p.status === "active" && logs.data)
                return (
                  <SetLogger
                    key={today}
                    athleteId={athleteId}
                    exercise={e}
                    position={position}
                    group={group}
                    logs={logs.data}
                    today={today}
                    onRest={(seconds) => setRest(startRest(e.exercise_name, seconds))}
                  />
                );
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
      {rest && <RestTimer rest={rest} onChange={setRest} />}
      {editing && (
        <WorkoutPlanEditor athleteId={athleteId} {...editing} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function SaveAsTemplate({ plan }: { plan: WorkoutPlan }) {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: () => saveTemplate(null, plan),
    onSuccess: () => toast({ title: "Modello salvato", description: "Lo trovi in Modelli di scheda." }),
    onError: (e) => toast({ title: "Modello non salvato", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["workout-templates"] }),
  });
  return (
    <Button size="sm" variant="ghost" disabled={save.isPending} onClick={() => save.mutate()}>
      Salva come modello
    </Button>
  );
}
