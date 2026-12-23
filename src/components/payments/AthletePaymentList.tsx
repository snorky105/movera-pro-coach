import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LoadError } from "@/components/LoadError";
import { StateBadge } from "@/components/payments/StateBadge";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import type { AssignmentType } from "@/lib/assignments";
import {
  callPayments, currentPurchase, fetchAthletePayments, fetchSales, isRenewing, paymentsKey, priceText, purchaseState, saveAccess,
  type Access, type AthletePayment,
} from "@/lib/payments";

const ORDER = { bad: 0, soon: 1, ok: 2, none: 3 };

/** Chi ha pagato, chi è in scadenza e chi no. Prima quelli da guardare. */
export function AthletePaymentList({ userId, type }: { userId: string; type: AssignmentType }) {
  const queryClient = useQueryClient();
  const athletes = useQuery({ queryKey: paymentsKey(userId, "athletes"), queryFn: fetchAthletePayments });
  const sales = useQuery({ queryKey: paymentsKey(userId, "sales"), queryFn: () => fetchSales(userId) });
  const options = {
    onError: (e: Error) => toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["payments"] }),
  };
  const access = useMutation({
    mutationFn: ({ athlete, value }: { athlete: AthletePayment; value: Access | null }) => saveAccess(userId, athlete, value),
    onSuccess: () => toast({ title: "Accesso aggiornato" }),
    ...options,
  });
  const cancel = useMutation({
    mutationFn: (purchase: string) => callPayments({ action: "cancel", purchase }),
    onSuccess: () => toast({ title: "Rinnovo disdetto" }),
    ...options,
  });

  const error = athletes.error ?? sales.error;
  if (error) return <LoadError error={error} />;
  if (!athletes.data || !sales.data) return <Skeleton className="h-40" />;
  const rows = athletes.data
    .filter((a) => a.type === type)
    .map((athlete) => {
      const purchase = currentPurchase(sales.data.filter((p) => p.athlete_id === athlete.athlete_id && p.type === type));
      return { athlete, purchase, state: purchase && purchaseState(purchase) };
    })
    .sort((a, b) => (a.state ? ORDER[a.state.tone] : 4) - (b.state ? ORDER[b.state.tone] : 4));
  if (!rows.length) return <p className="text-sm text-muted-foreground">Non hai ancora atleti collegati.</p>;

  return (
    <ul className="divide-y divide-border rounded-lg border border-border bg-card">
      {rows.map(({ athlete: a, purchase: p, state }) => (
        <li key={a.athlete_id} aria-label={a.name} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
          <div className="min-w-0 flex-1 basis-60">
            <div className="flex flex-wrap items-center gap-2 font-medium">
              <span className="min-w-0 break-words">{a.name}</span>
              {state && <StateBadge state={state} />}
              {a.blocked && <Badge variant="destructive">Bloccato</Badge>}
              {!a.linked && <Badge variant="outline">Non più seguito</Badge>}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {p && state ? `${p.title}, ${priceText(p)}. ${state.text}.` : "Nessun pacchetto comprato da Movera."}
            </p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <Select
              value={a.access ?? "auto"}
              disabled={access.isPending}
              onValueChange={(v) => access.mutate({ athlete: a, value: v === "auto" ? null : (v as Access) })}
            >
              <SelectTrigger aria-label={`Accesso di ${a.name}`} className="w-full sm:w-52"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Segue la regola</SelectItem>
                <SelectItem value="open">Sempre aperto</SelectItem>
                <SelectItem value="blocked">Bloccato</SelectItem>
              </SelectContent>
            </Select>
            {p && isRenewing(p) && (
              <ConfirmButton
                size="sm" variant="ghost" disabled={cancel.isPending}
                title="Disdire il rinnovo?"
                description={`${a.name} non pagherà più "${p.title}". Quello che ha già pagato resta valido fino alla scadenza.`}
                confirmLabel="Disdici rinnovo"
                onConfirm={() => cancel.mutate(p.id)}
              >
                Disdici rinnovo
              </ConfirmButton>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
