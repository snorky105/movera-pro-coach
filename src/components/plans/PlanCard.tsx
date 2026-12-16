import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/dates";
import {
  deleteDraft,
  plansKey,
  setPlanStatus,
  STATUS_LABELS,
  type PlanStatus,
  type PlanTable,
} from "@/lib/plans";

type Plan = {
  id: string;
  title: string;
  description: string | null;
  status: PlanStatus;
  start_date: string | null;
  end_date: string | null;
};

type Props = { plan: Plan; actions?: React.ReactNode; children: React.ReactNode };

export function PlanCard({ plan, actions, children }: Props) {
  const dates = [
    plan.start_date && `dal ${formatDate(plan.start_date)}`,
    plan.end_date && `al ${formatDate(plan.end_date)}`,
  ].filter(Boolean);
  return (
    <Card className="p-6 border-border/60">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h3 className="font-display text-xl font-semibold flex items-center gap-2.5">
            {plan.title}
            <Badge variant={plan.status === "active" ? "default" : "outline"}>{STATUS_LABELS[plan.status]}</Badge>
          </h3>
          {plan.description && <p className="text-sm text-muted-foreground mt-1 whitespace-pre-line">{plan.description}</p>}
          {dates.length > 0 && <p className="text-xs text-muted-foreground mt-1">Valido {dates.join(" ")}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </Card>
  );
}

/** Ciclo di vita di un piano: bozza -> attivo -> archiviato. Solo per chi può modificarlo. */
export function PlanStatusActions({ table, plan, athleteId }: { table: PlanTable; plan: Plan; athleteId: string }) {
  const queryClient = useQueryClient();
  const options = {
    onError: (e: Error) => toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: plansKey(table, athleteId) }),
  };
  const status = useMutation({
    mutationFn: (next: PlanStatus) => setPlanStatus(table, plan.id, next),
    onSuccess: (_d, next) =>
      toast({ title: next === "active" ? "Piano attivato: ora l'atleta lo vede" : "Piano archiviato" }),
    ...options,
  });
  const remove = useMutation({
    mutationFn: () => deleteDraft(table, plan.id),
    onSuccess: () => toast({ title: "Bozza eliminata" }),
    ...options,
  });
  const busy = status.isPending || remove.isPending;

  if (plan.status === "active") {
    return (
      <Button size="sm" variant="outline" disabled={busy} onClick={() => status.mutate("archived")}>
        Archivia
      </Button>
    );
  }
  return (
    <>
      <Button size="sm" disabled={busy} onClick={() => status.mutate("active")}>
        {plan.status === "draft" ? "Attiva" : "Riattiva"}
      </Button>
      {plan.status === "draft" && (
        <ConfirmButton
          size="sm"
          variant="ghost"
          disabled={busy}
          title="Eliminare la bozza?"
          description={`"${plan.title}" verrà eliminata definitivamente.`}
          confirmLabel="Elimina"
          onConfirm={() => remove.mutate()}
        >
          Elimina
        </ConfirmButton>
      )}
    </>
  );
}
