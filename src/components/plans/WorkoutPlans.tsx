import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { PdfButton } from "@/components/plans/PdfButton";
import { PlanActions, PlanCard } from "@/components/plans/PlanCard";
import { TemplatePicker } from "@/components/plans/TemplatePicker";
import { WorkoutPlanEditor, type PlanSource } from "@/components/plans/WorkoutPlanEditor";
import { WorkoutSession } from "@/components/plans/WorkoutSession";
import { WorkoutPlanView } from "@/components/plans/WorkoutPlanView";
import { RestTimer } from "@/components/RestTimer";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { usePlanAccess } from "@/hooks/usePlanAccess";
import { useSports } from "@/hooks/useSports";
import { useToday } from "@/hooks/useToday";
import { toast } from "@/hooks/use-toast";
import { cyclesKey, fetchCycles, planAt, weekAt } from "@/lib/cycles";
import { addDays, formatDate } from "@/lib/dates";
import { activeFirst, fetchWorkoutPlans, plansKey, type WorkoutPlan } from "@/lib/plans";
import { describeSets, fetchSetLogs, lastSession, setLogsKey } from "@/lib/setLogs";
import { startRest, type Rest } from "@/lib/rest";
import { fetchTemplates, saveTemplate, templatesKey } from "@/lib/templates";
import { LoadError } from "@/components/LoadError";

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

  // All'atleta le serie arrivano già adattate alla settimana del suo programma.
  const cycles = useQuery({ queryKey: cyclesKey(athleteId), queryFn: () => fetchCycles(athleteId), enabled: access.own });
  const week = access.own && cycles.data ? weekAt(cycles.data, today) : undefined;

  if (error) return <LoadError error={error} />;
  if (isPending || (access.own && (logs.isPending || cycles.isPending))) return <Skeleton className="h-60" />;
  const plans = activeFirst(access.visible(data)).filter((p) => !activeOnly || p.status === "active");

  // Chi ha già una scheda in corso apre la pagina per allenarsi, non per crearne un'altra.
  const last = access.own && plans.some((p) => p.status === "active");
  const create = access.canCreate && (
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
      <Button variant={last ? "outline" : "default"} className="gap-1.5" onClick={() => setEditing({})}>
        <Plus className="h-4 w-4" /> Nuova scheda
      </Button>
    </div>
  );

  return (
    <div className="space-y-5">
      {!last && create}
      {logs.error && <p className="text-sm text-destructive">Serie eseguite non disponibili: {logs.error.message}</p>}
      {cycles.error && <p className="text-sm text-destructive">Programma non disponibile: le serie sono quelle della scheda. {cycles.error.message}</p>}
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
              <PdfButton
                plan={p}
                athleteId={athleteId}
                build={(pdf, info) => {
                  const shown = planAt(p, week);
                  const note = shown !== p && week && `Serie della settimana dal ${formatDate(week.monday, "d MMMM")}: ${week.meso.title}, ${week.inMeso} di ${week.meso.weeks.length}`;
                  return pdf.buildWorkoutPdf(shown, { ...info, note: note || null });
                }}
              />
            </>
          }
        >
          {access.own && p.status === "active" && logs.data ? (
            <WorkoutSession
              athleteId={athleteId}
              plan={planAt(p, week)}
              logs={logs.data}
              onRest={(exercise, seconds) => setRest(startRest(exercise, seconds))}
            />
          ) : (
            <WorkoutPlanView
              plan={p}
              athleteId={athleteId}
              volume
              pick
              renderExercise={(e) => {
                const sets = lastSession(logs.data ?? [], e.id);
                return (
                  sets.length > 0 && (
                    <p className="mt-1 text-xs text-primary">
                      Eseguito il {formatDate(sets[0].log_date)}: {describeSets(sets)}
                    </p>
                  )
                );
              }}
            />
          )}
        </PlanCard>
      ))}
      {last && create}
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
