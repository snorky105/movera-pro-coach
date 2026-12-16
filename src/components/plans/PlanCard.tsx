import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { usePlanAccess } from "@/hooks/usePlanAccess";
import { useSports } from "@/hooks/useSports";
import { toast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/dates";
import {
  archiveFormerPlan,
  deleteDraft,
  plansKey,
  setPlanStatus,
  STATUS_LABELS,
  type PlanOwner,
  type PlanStatus,
  type PlanTable,
} from "@/lib/plans";

type Plan = {
  id: string;
  title: string;
  description: string | null;
  status: PlanStatus;
  owner: PlanOwner;
  /** Solo le schede di allenamento. */
  sport?: string | null;
  start_date: string | null;
  end_date: string | null;
};

type Props = {
  plan: Plan;
  /** Chi guarda è l'atleta stesso. */
  own: boolean;
  actions?: React.ReactNode;
  children: React.ReactNode;
};

export function PlanCard({ plan, own, actions, children }: Props) {
  const { nameOf } = useSports();
  const dates = [
    plan.start_date && `dal ${formatDate(plan.start_date)}`,
    plan.end_date && `al ${formatDate(plan.end_date)}`,
  ].filter(Boolean);
  return (
    <Card className="p-6 border-border/60">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h3 className="font-display text-xl font-semibold flex flex-wrap items-center gap-2.5">
            {plan.title}
            <Badge variant={plan.status === "active" ? "default" : "outline"}>{STATUS_LABELS[plan.status]}</Badge>
            {plan.sport && <Badge variant="secondary">{nameOf(plan.sport)}</Badge>}
            {own !== (plan.owner === "athlete") && (
              <Badge variant="outline">{own ? "Dal professionista" : "Creato dall'atleta"}</Badge>
            )}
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

type ActionsProps = {
  table: PlanTable;
  plan: Plan;
  athleteId: string;
  access: ReturnType<typeof usePlanAccess>;
  onEdit: () => void;
};

/** Azioni su un piano secondo i permessi. Ciclo di vita: bozza -> attivo -> archiviato. */
export function PlanActions({ table, plan, athleteId, access, onEdit }: ActionsProps) {
  const queryClient = useQueryClient();
  const options = {
    onError: (e: Error) => toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: plansKey(table, athleteId) }),
  };
  const canEdit = access.canEdit(plan);
  const status = useMutation({
    mutationFn: (next: PlanStatus) =>
      canEdit ? setPlanStatus(table, plan.id, next) : archiveFormerPlan(table, plan.id),
    onSuccess: (_d, next) =>
      toast({
        title: next !== "active" ? "Piano archiviato" : access.own ? "Piano attivato" : "Piano attivato: ora l'atleta lo vede",
      }),
    ...options,
  });
  const remove = useMutation({
    mutationFn: () => deleteDraft(table, plan.id),
    onSuccess: () => toast({ title: "Bozza eliminata" }),
    ...options,
  });
  const busy = status.isPending || remove.isPending;

  if (access.canArchiveFormer(plan)) {
    return (
      <ConfirmButton
        size="sm"
        variant="outline"
        disabled={busy}
        title="Archiviare questo piano?"
        description={`"${plan.title}" è del professionista che ti seguiva: una volta archiviato non potrai riattivarlo.`}
        confirmLabel="Archivia"
        onConfirm={() => status.mutate("archived")}
      >
        Archivia
      </ConfirmButton>
    );
  }
  if (!canEdit) return null;
  return (
    <>
      <Button size="sm" variant="outline" onClick={onEdit}>Modifica</Button>
      {plan.status === "active" ? (
        <Button size="sm" variant="outline" disabled={busy} onClick={() => status.mutate("archived")}>
          Archivia
        </Button>
      ) : (
        <Button size="sm" disabled={busy} onClick={() => status.mutate("active")}>
          {plan.status === "draft" ? "Attiva" : "Riattiva"}
        </Button>
      )}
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
