import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { NutritionPlanEditor } from "@/components/plans/NutritionPlanEditor";
import { NutritionPlanView } from "@/components/plans/NutritionPlanView";
import { PlanActions, PlanCard } from "@/components/plans/PlanCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlanAccess } from "@/hooks/usePlanAccess";
import { activeFirst, fetchNutritionPlans, plansKey, type NutritionPlan } from "@/lib/plans";

/** Piani alimentari di un atleta. `editable` solo per il nutrizionista; l'atleta gestisce i propri. */
export function NutritionPlans({ athleteId, editable = false }: { athleteId: string; editable?: boolean }) {
  const [editing, setEditing] = useState<NutritionPlan | "new" | null>(null);
  const access = usePlanAccess("nutrition_plans", athleteId, editable);
  const { data, isPending, error } = useQuery({
    queryKey: plansKey("nutrition_plans", athleteId),
    queryFn: () => fetchNutritionPlans(athleteId),
  });

  if (error) return <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>;
  if (isPending) return <Skeleton className="h-60" />;
  const plans = activeFirst(access.visible(data));
  // Attivare un piano proprio archivierebbe quello del nutrizionista: lo vieta anche il database.
  const locked = access.own && access.followed !== false;

  return (
    <div className="space-y-5">
      {access.canCreate && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {access.own && access.followed
              ? "Sei seguito da un nutrizionista: puoi preparare bozze, ma il piano attivo resta il suo."
              : "Attivare un piano archivia quello attivo in precedenza."}
          </p>
          <Button className="gap-1.5" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Nuovo piano
          </Button>
        </div>
      )}
      {plans.length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {access.canCreate
            ? "Nessun piano. Creane uno: resterà in bozza finché non lo attivi."
            : "Nessun piano alimentare attivo."}
        </p>
      )}
      {plans.map((p) => (
        <PlanCard
          key={p.id}
          plan={p}
          own={access.own}
          actions={
            <PlanActions
              table="nutrition_plans"
              plan={p}
              athleteId={athleteId}
              access={access}
              activationLocked={locked}
              onEdit={() => setEditing(p)}
            />
          }
        >
          <NutritionPlanView plan={p} />
        </PlanCard>
      ))}
      {editing && (
        <NutritionPlanEditor
          athleteId={athleteId}
          plan={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
