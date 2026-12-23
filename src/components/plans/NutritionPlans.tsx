import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { AthletePlan } from "@/components/nutrition/AthletePlan";
import { NutritionPlanEditor, type MealPlanSource } from "@/components/plans/NutritionPlanEditor";
import { NutritionPlanView } from "@/components/plans/NutritionPlanView";
import { PdfButton } from "@/components/plans/PdfButton";
import { PlanActions, PlanCard } from "@/components/plans/PlanCard";
import { TemplatePicker } from "@/components/plans/TemplatePicker";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { usePlanAccess } from "@/hooks/usePlanAccess";
import { toast } from "@/hooks/use-toast";
import { count } from "@/lib/numbers";
import { fetchNutritionTemplates, nutritionTemplatesKey, reuseDays, saveNutritionTemplate } from "@/lib/nutritionTemplates";
import { activeFirst, daysOf, fetchNutritionPlans, plansKey, type NutritionPlan } from "@/lib/plans";
import { LoadError } from "@/components/LoadError";

/** Piani alimentari di un atleta. Li scrive solo il nutrizionista (`editable`); gli altri leggono quello attivo. */
export function NutritionPlans({ athleteId, editable = false }: { athleteId: string; editable?: boolean }) {
  const [editing, setEditing] = useState<{ plan?: NutritionPlan; from?: MealPlanSource } | null>(null);
  const { user } = useAuth();
  const access = usePlanAccess("nutrition_plans", athleteId, editable);
  const { data, isPending, error } = useQuery({
    queryKey: plansKey("nutrition_plans", athleteId),
    queryFn: () => fetchNutritionPlans(athleteId),
  });

  if (error) return <LoadError error={error} />;
  if (isPending) return <Skeleton className="h-60" />;
  const plans = activeFirst(access.visible(data));

  return (
    <div className="space-y-5">
      {access.canCreate && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">Attivare un piano archivia quello attivo in precedenza.</p>
          <div className="flex flex-wrap gap-2">
            <TemplatePicker
              queryKey={nutritionTemplatesKey(user?.id)}
              queryFn={fetchNutritionTemplates}
              hint={(t) => count(t.days.length, "giornata", "giornate")}
              empty={
                <>
                  Nessun modello. Creane uno in <Link className="underline" to="/app/nutrizione/modelli">Modelli di piano</Link>{" "}
                  oppure usa "Salva come modello" su un piano esistente.
                </>
              }
              onPick={(t) => setEditing({ from: { ...t, days: reuseDays(t.days) } })}
            />
            <Button className="gap-1.5" onClick={() => setEditing({})}>
              <Plus className="h-4 w-4" /> Nuovo piano
            </Button>
          </div>
        </div>
      )}
      {plans.length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {access.canCreate
            ? "Nessun piano. Creane uno: resterà in bozza finché non lo attivi."
            : access.own
              ? "Nessun piano attivo. I piani alimentari li prepara un nutrizionista: puoi sceglierne uno dalla vetrina."
              : "Nessun piano alimentare attivo."}
        </p>
      )}
      {plans.map((p) => (
        <PlanCard
          key={p.id}
          plan={p}
          own={access.own}
          actions={
            <>
              <PlanActions table="nutrition_plans" plan={p} athleteId={athleteId} access={access} onEdit={() => setEditing({ plan: p })} />
              {access.canEdit(p) && (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setEditing({ from: { ...p, title: `${p.title.slice(0, 112)} (copia)`, days: reuseDays(daysOf(p), true) } })}
                  >
                    Duplica
                  </Button>
                  <SaveAsTemplate plan={p} />
                </>
              )}
              <PdfButton plan={p} athleteId={athleteId} build={(pdf, info) => pdf.buildNutritionPdf(p, daysOf(p), info)} />
            </>
          }
        >
          {access.own && p.status === "active" ? <OwnPlan athleteId={athleteId} plan={p} /> : <NutritionPlanView plan={p} />}
        </PlanCard>
      ))}
      {editing && (
        <NutritionPlanEditor athleteId={athleteId} {...editing} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function OwnPlan({ athleteId, plan }: { athleteId: string; plan: NutritionPlan }) {
  // I piani vecchi diventano giornate con id nuovi: vanno calcolate una volta sola.
  const days = useMemo(() => daysOf(plan), [plan]);
  return days.length ? <AthletePlan athleteId={athleteId} days={days} /> : <NutritionPlanView plan={plan} />;
}

function SaveAsTemplate({ plan }: { plan: NutritionPlan }) {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: () => saveNutritionTemplate(null, { title: plan.title, description: plan.description, days: daysOf(plan) }),
    onSuccess: () => toast({ title: "Modello salvato", description: "Lo trovi in Modelli di piano." }),
    onError: (e) => toast({ title: "Modello non salvato", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["nutrition-templates"] }),
  });
  return (
    <Button size="sm" variant="ghost" disabled={save.isPending} onClick={() => save.mutate()}>
      Salva come modello
    </Button>
  );
}
