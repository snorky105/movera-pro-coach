import { useEffect, useRef } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LoadError } from "@/components/LoadError";
import { Page } from "@/components/Page";
import { PageHeader } from "@/components/PageHeader";
import { AccessNotice } from "@/components/payments/AccessNotice";
import { StateBadge } from "@/components/payments/StateBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { callPayments, fetchPackages, fetchPurchases, isRenewing, openStripe, paymentsKey, priceText, purchaseState } from "@/lib/payments";
import { athleteTeamKey, fetchAthleteTeam } from "@/pages/AthleteTeam";

const onError = (e: Error) => toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" });

/** Area atleta: cosa ha comprato e cosa può comprare da chi lo segue. */
export default function AthletePayments() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["payments"] });
  const bought = useQuery({ queryKey: paymentsKey(user?.id, "purchases"), queryFn: () => fetchPurchases(user!.id), enabled: !!user });
  const team = useQuery({ queryKey: athleteTeamKey(user?.id), queryFn: () => fetchAthleteTeam(user!.id), enabled: !!user });
  const pros = team.data?.filter((a) => a.status === "active") ?? [];
  const shops = useQueries({
    queries: pros.map((a) => ({
      queryKey: paymentsKey(user?.id, "shop", a.professional_id, a.assignment_type),
      queryFn: () => fetchPackages(a.professional_id, a.assignment_type),
    })),
  });

  // Al ritorno dal pagamento si chiede subito a Stripe com'è andata.
  const paid = params.get("acquisto");
  const asked = useRef(false);
  const { mutate: confirm, isPending: confirming, error: unconfirmed } = useMutation({
    mutationFn: (purchase: string) => callPayments({ action: "confirm", purchase }),
    onSettled: refresh,
  });
  useEffect(() => {
    if (!paid || !user || asked.current) return;
    asked.current = true;
    confirm(paid);
  }, [paid, user, confirm]);
  const arrived = bought.data?.some((p) => p.id === paid);

  const stripe = useMutation({ mutationFn: openStripe, onError });
  const cancel = useMutation({
    mutationFn: (purchase: string) => callPayments({ action: "cancel", purchase }),
    onSuccess: () => toast({ title: "Rinnovo disdetto" }),
    onError,
    onSettled: refresh,
  });

  const error = bought.error ?? team.error ?? shops.find((s) => s.error)?.error;
  if (error) return <Page width="narrow"><LoadError error={error} /></Page>;
  if (!bought.data || !team.data || shops.some((s) => s.isPending)) return <Page width="narrow"><Skeleton className="h-60" /></Page>;
  const offers = pros.map((a, i) => ({ pro: a, packages: shops[i].data ?? [] })).filter((o) => o.packages.length);

  return (
    <Page width="narrow">
      <PageHeader title="Pagamenti" description="I pacchetti di chi ti segue. Paghi direttamente a lui, su una pagina sicura di Stripe." />
      <AccessNotice />
      {paid && (
        <p role="status" className="mb-6 text-sm">
          {arrived ? "Pagamento ricevuto. Grazie!"
            : confirming ? "Controlliamo il pagamento..."
            : unconfirmed ? "Non siamo riusciti a controllare il pagamento. Ricarica la pagina tra poco, prima di riprovare a pagare."
            : "Il pagamento non risulta ancora completato. Con alcuni metodi serve qualche giorno: lo vedrai qui appena arriva."}
        </p>
      )}

      {bought.data.length > 0 && (
        <section aria-label="I tuoi pacchetti" className="mb-10">
          <h2 className="mb-3 font-display text-xl font-bold">I tuoi pacchetti</h2>
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {bought.data.map((p) => {
              const state = purchaseState(p);
              return (
                <li key={p.id} aria-label={p.title} className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1 basis-60">
                    <div className="flex flex-wrap items-center gap-2 font-medium"><span className="min-w-0 break-words">{p.title}</span><StateBadge state={state} /></div>
                    <p className="mt-1 text-sm text-muted-foreground">{priceText(p)}. {state.text}.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {p.stripe_customer_id && (
                      <Button size="sm" variant={p.status === "past_due" ? "default" : "outline"} disabled={stripe.isPending} onClick={() => stripe.mutate({ action: "portal", purchase: p.id })}>
                        {p.status === "past_due" ? "Aggiorna la carta" : p.renews ? "Carta e ricevute" : "Ricevute"}
                      </Button>
                    )}
                    {isRenewing(p) && (
                      <ConfirmButton
                        size="sm" variant="ghost" disabled={cancel.isPending}
                        title="Disdire il rinnovo?"
                        description="Non pagherai più. Quello che hai già pagato resta valido fino alla scadenza."
                        confirmLabel="Disdici rinnovo"
                        onConfirm={() => cancel.mutate(p.id)}
                      >
                        Disdici rinnovo
                      </ConfirmButton>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {offers.map(({ pro, packages }) => {
        const name = pro.professional?.full_name || (pro.assignment_type === "coaching" ? "Il tuo coach" : "Il tuo nutrizionista");
        return (
          <section key={pro.id} aria-label={`Pacchetti di ${name}`} className="mb-10">
            <h2 className="font-display text-xl font-bold">{name}</h2>
            <p className="mb-3 text-sm text-muted-foreground">{pro.assignment_type === "coaching" ? "Coach" : "Nutrizionista"}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {packages.map((p) => (
                <Card key={p.id} role="article" aria-label={p.title} className="flex flex-col p-4 sm:p-5">
                  <h3 className="break-words font-medium">{p.title}</h3>
                  <p className="mt-1 font-display text-lg font-bold">{priceText(p)}</p>
                  {p.description && <p className="mt-2 whitespace-pre-line break-words text-sm text-muted-foreground">{p.description}</p>}
                  <p className="mb-4 mt-2 text-xs text-muted-foreground">{p.renews ? "Si rinnova da solo: puoi disdire quando vuoi." : "Pagamento unico, non si rinnova."}</p>
                  <Button className="mt-auto" disabled={stripe.isPending} aria-label={`Compra ${p.title}`} onClick={() => stripe.mutate({ action: "buy", package: p.id })}>Compra</Button>
                </Card>
              ))}
            </div>
          </section>
        );
      })}
      {!offers.length && !bought.data.length && (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {pros.length ? "Chi ti segue non ha pacchetti in vendita su Movera." : "Quando un professionista ti segue, qui trovi i suoi pacchetti."}
        </p>
      )}
    </Page>
  );
}
