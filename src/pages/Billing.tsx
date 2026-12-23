import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { ConfirmButton } from "@/components/ConfirmButton";
import { PageHeader } from "@/components/PageHeader";
import { Field } from "@/components/plans/PlanFields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { useBilling } from "@/hooks/useBilling";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { PLANS, STUDIO, YEAR_MONTHS, billingKey, callBilling, daysLeft, planName, studioEuro, type Billing as BillingData, type Interval, type PlanId } from "@/lib/billing";
import { formatDate } from "@/lib/dates";
import { unwrap } from "@/lib/query";
import { Page } from "@/components/Page";
import { LoadError } from "@/components/LoadError";

const onError = (e: Error) =>
  toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" });

export default function Billing() {
  const [params] = useSearchParams();
  const paid = params.get("esito") === "ok";
  const { data, isPending, error, isPro } = useBilling(paid);

  return (
    <Page width="narrow">
      <PageHeader title="Abbonamento" description="Il tuo piano, i pagamenti e le fatture." />
      {!isPro ? (
        <p className="text-muted-foreground">Per gli atleti Movera è gratuito: non c'è nessun abbonamento da gestire.</p>
      ) : error ? (
        <LoadError error={error} />
      ) : isPending ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="space-y-8">
          {data.invites.map((i) => <InviteCard key={i.id} invite={i} />)}
          <Status data={data} waiting={paid && !data.subscription} />
          {!data.studio && <Plans data={data} />}
          {data.source === "subscription" && data.plan === "studio" && <Team seats={data.subscription!.seats} />}
          <p className="text-sm text-muted-foreground">
            Prezzi IVA 22% esclusa. I pagamenti sono gestiti da Stripe: Movera non vede e non conserva i dati della carta.
          </p>
        </div>
      )}
    </Page>
  );
}

function useRefresh() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: billingKey(user?.id) });
    queryClient.invalidateQueries({ queryKey: ["studio"] });
  };
}

/** Apre una pagina di Stripe (pagamento o gestione). */
function useStripePage() {
  return useMutation({
    mutationFn: async ({ action, plan, seats, interval }: { action: "checkout" | "portal"; plan?: PlanId; seats?: number; interval?: Interval }) => {
      const { url } = await callBilling(action, plan, seats, interval);
      if (!url) throw new Error("Pagina di pagamento non disponibile. Riprova.");
      window.location.assign(url);
    },
    onError,
  });
}

function describe(data: BillingData): string {
  const sub = data.subscription;
  if (data.source === "studio") return `Sei nello studio di ${data.studio?.owner}: il suo piano copre anche te, senza limite di atleti.`;
  if (data.source === "trial") return `Hai tutte le funzioni, senza limite di atleti, fino al ${formatDate(data.trial_ends_at!)}. Poi scegli un piano.`;
  if (data.source === "expired") {
    return sub
      ? "Il pagamento non è riuscito e l'abbonamento è sospeso: aggiorna la carta per riprendere."
      : "Vedi ancora i dati dei tuoi atleti, ma non puoi modificarli né aggiungere atleti finché non scegli un piano.";
  }
  const date = sub?.current_period_end ? formatDate(sub.current_period_end) : "";
  if (sub?.status === "past_due") return "L'ultimo pagamento non è riuscito: aggiorna la carta da \"Pagamenti e fatture\".";
  if (sub?.cancel_at_period_end) return `Hai disdetto: il piano resta attivo fino al ${date}, poi passi in sola lettura.`;
  if (sub?.status === "trialing") return `La prova gratuita continua fino al ${date}. Il primo pagamento parte quel giorno.`;
  return `Si rinnova il ${date}.`;
}

function Status({ data, waiting }: { data: BillingData; waiting: boolean }) {
  const refresh = useRefresh();
  const stripe = useStripePage();
  const leave = useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.rpc("studio_remove_member", { _id: id })),
    onSuccess: () => toast({ title: "Sei uscito dallo studio" }),
    onError,
    onSettled: refresh,
  });
  const days = daysLeft(data.trial_ends_at);
  const title =
    data.source === "trial" ? `Prova gratuita: ${days === 1 ? "1 giorno" : `${days} giorni`}`
    : data.source === "expired" ? "Sola lettura"
    : `Piano ${planName(data.plan)}`;

  return (
    <section aria-label="Situazione attuale">
      <Card className="p-4 sm:p-6 space-y-4">
        {waiting ? (
          <p role="status">Pagamento ricevuto: stiamo attivando il piano, di solito bastano pochi secondi.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl font-bold">{title}</h2>
              <Badge variant="outline">
                {data.athletes} {data.max_athletes !== null ? `di ${data.max_athletes} atleti` : data.athletes === 1 ? "atleta" : "atleti"}
              </Badge>
            </div>
            <p className="text-muted-foreground">{describe(data)}</p>
          </>
        )}
        {data.studio && data.subscription && !data.subscription.cancel_at_period_end && (
          <p className="text-sm">Hai anche un abbonamento tuo, che continua a rinnovarsi: puoi disdirlo da "Pagamenti e fatture".</p>
        )}
        <div className="flex flex-wrap gap-3">
          {data.has_customer && (
            <Button variant="outline" disabled={stripe.isPending} onClick={() => stripe.mutate({ action: "portal" })}>
              Pagamenti e fatture
            </Button>
          )}
          {data.studio && (
            <ConfirmButton
              variant="outline"
              disabled={leave.isPending}
              title="Uscire dallo studio?"
              description="Non sarai più coperto dal suo piano: per continuare a lavorare ti servirà un abbonamento tuo."
              confirmLabel="Esci"
              onConfirm={() => leave.mutate(data.studio!.id)}
            >
              Esci dallo studio
            </ConfirmButton>
          )}
        </div>
      </Card>
    </section>
  );
}

function Plans({ data }: { data: BillingData }) {
  const refresh = useRefresh();
  const stripe = useStripePage();
  const sub = data.subscription;
  const change = useMutation({
    mutationFn: ({ plan, seats }: { plan: PlanId; seats?: number }) => callBilling("change", plan, seats, interval),
    onSuccess: (_d, { plan, seats }) => {
      toast({ title: `Ora hai il piano ${planName(plan)}${seats ? ` per ${seats} professionisti` : ""}` });
      setPicked(null);
      setEvery(null);
    },
    onError,
    onSettled: refresh,
  });
  const busy = stripe.isPending || change.isPending;
  const [picked, setPicked] = useState<number | null>(null);
  const [every, setEvery] = useState<Interval | null>(null);
  const paidEvery = sub?.interval ?? "month";
  const interval = every ?? (sub ? paidEvery : "month");
  const yearly = interval === "year";
  const months = yearly ? YEAR_MONTHS : 1;
  const minSeats = Math.max(STUDIO.included, data.members + 1);
  const studioSeats = picked ?? (sub?.plan === "studio" ? sub.seats : minSeats);

  return (
    <section aria-label="Piani" className="space-y-4">
      <div role="group" aria-label="Ogni quanto paghi" className="flex flex-wrap gap-2">
        {([["month", "Ogni mese"], ["year", "Ogni anno, 2 mesi gratis"]] as const).map(([id, label]) => (
          <Button key={id} variant={interval === id ? "default" : "outline"} aria-pressed={interval === id} disabled={busy} onClick={() => setEvery(id)}>
            {label}
          </Button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {PLANS.map((p) => {
          const isStudio = p.id === "studio";
          const seats = isStudio ? studioSeats : undefined;
          const samePlan = sub?.plan === p.id && (!isStudio || sub.seats === studioSeats);
          const isCurrent = samePlan && paidEvery === interval;
          const target = samePlan ? (yearly ? "pagamento annuale" : "pagamento mensile")
            : isStudio && sub?.plan === p.id ? `${studioSeats} professionisti` : p.name;
          const monthly = isStudio ? studioEuro(studioSeats) : p.euro;
          const tooSmall = p.maxAthletes !== null && data.athletes > p.maxAthletes;
          return (
            <Card key={p.id} className={`flex flex-col gap-4 p-6 ${sub?.plan === p.id ? "border-primary" : "border-border/60"}`}>
              <div>
                <h3 className="font-display text-lg font-bold">{p.name}</h3>
                <p><span className="font-display text-3xl font-bold">{yearly ? monthly * YEAR_MONTHS : monthly} €</span> {yearly ? "all'anno" : "al mese"}</p>
                {yearly && <p className="text-sm text-muted-foreground">Invece di {monthly * 12} €</p>}
              </div>
              <ul className="flex-1 space-y-1 text-sm text-muted-foreground">
                <li>{p.maxAthletes ? `Fino a ${p.maxAthletes} atleti` : "Atleti senza limite"}</li>
                <li>{isStudio ? `${STUDIO.included} professionisti compresi, poi ${STUDIO.extra * months} € l'uno e ${STUDIO.discounted * months} € dall'undicesimo` : "1 professionista"}</li>
                <li>Tutte le funzioni, con il tuo logo e i tuoi colori</li>
              </ul>
              {isStudio && (
                <div className="space-y-1">
                  <label htmlFor="studio-seats" className="text-sm font-medium">Professionisti, te compreso</label>
                  <select
                    id="studio-seats"
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={studioSeats}
                    disabled={busy}
                    onChange={(e) => setPicked(Number(e.target.value))}
                  >
                    {Array.from({ length: STUDIO.max - minSeats + 1 }, (_, i) => minSeats + i).map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <p className="text-xs text-muted-foreground">
                    Siete più di {STUDIO.max}? <Link to="/contatti" className="underline underline-offset-4">Contattaci</Link>
                  </p>
                </div>
              )}
              {isCurrent ? (
                <Button variant="outline" disabled>Il tuo piano</Button>
              ) : tooSmall ? (
                <p className="text-sm text-muted-foreground">Segui {data.athletes} atleti: serve un piano più grande.</p>
              ) : sub ? (
                <ConfirmButton
                  variant="outline"
                  disabled={busy}
                  aria-label={`Passa a ${target}`}
                  title={samePlan ? `Passare al ${target}?` : isStudio ? `Passare a Studio per ${studioSeats} professionisti?` : `Passare al piano ${p.name}?`}
                  description={
                    "Il cambio è immediato. Se costa di più paghi subito la differenza, se costa meno la scaliamo dai prossimi pagamenti." +
                    (sub.plan === "studio" && !isStudio ? " I colleghi del tuo studio non saranno più coperti." : "")
                  }
                  confirmLabel={`Passa a ${target}`}
                  onConfirm={() => change.mutate({ plan: p.id, seats })}
                >
                  Passa a {target}
                </ConfirmButton>
              ) : (
                <Button disabled={busy} aria-label={`Scegli ${p.name}`} onClick={() => stripe.mutate({ action: "checkout", plan: p.id, seats, interval })}>
                  Scegli {p.name}
                </Button>
              )}
            </Card>
          );
        })}
      </div>
    </section>
  );
}

function InviteCard({ invite }: { invite: BillingData["invites"][number] }) {
  const refresh = useRefresh();
  const answer = useMutation({
    mutationFn: async (accept: boolean) =>
      unwrap(await supabase.rpc(accept ? "studio_accept" : "studio_remove_member", { _id: invite.id })),
    onSuccess: (_d, accept) => toast({ title: accept ? "Sei entrato nello studio" : "Invito rifiutato" }),
    onError,
    onSettled: refresh,
  });
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 border-primary/40 bg-primary-soft p-5">
      <p className="text-sm">
        <strong>{invite.owner}</strong> ti ha aggiunto al suo piano Studio. Non vedrà i tuoi atleti, né tu i suoi.
      </p>
      <div className="flex gap-2">
        <Button size="sm" disabled={answer.isPending} onClick={() => answer.mutate(true)}>Accetta</Button>
        <Button size="sm" variant="outline" disabled={answer.isPending} onClick={() => answer.mutate(false)}>Rifiuta</Button>
      </div>
    </Card>
  );
}

/** Colleghi coperti dal piano Studio. */
function Team({ seats }: { seats: number }) {
  const { user } = useAuth();
  const refresh = useRefresh();
  const [email, setEmail] = useState("");
  const members = useQuery({
    queryKey: ["studio", user?.id],
    queryFn: async () =>
      unwrap(await supabase.from("studio_members").select("id, email, member_id").eq("owner_id", user!.id).order("created_at")),
    enabled: !!user,
  });
  const add = useMutation({
    mutationFn: async () => unwrap(await supabase.rpc("studio_add_member", { _email: email.trim() })),
    onSuccess: () => {
      toast({ title: "Collega aggiunto", description: "Avvisalo tu: troverà l'invito nella pagina Abbonamento." });
      setEmail("");
    },
    onError,
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.rpc("studio_remove_member", { _id: id })),
    onSuccess: () => toast({ title: "Collega rimosso" }),
    onError,
    onSettled: refresh,
  });
  const rows = members.data ?? [];

  return (
    <section aria-label="Il tuo studio">
      <Card className="p-4 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display text-xl font-bold">Il tuo studio ({rows.length + 1} di {seats})</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Il tuo piano copre anche i colleghi. Ognuno usa il proprio account e vede solo i propri atleti.
          </p>
        </div>
        {members.error && <LoadError error={members.error} />}
        {rows.length > 0 && (
          <ul className="divide-y divide-border/60">
            {rows.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="min-w-0 break-all text-sm">
                  {m.email} <span className="text-muted-foreground">{m.member_id ? "attivo" : "deve accettare"}</span>
                </span>
                <ConfirmButton
                  size="sm"
                  variant="ghost"
                  disabled={remove.isPending}
                  aria-label={`Rimuovi ${m.email}`}
                  title={`Rimuovere ${m.email}?`}
                  description="Non sarà più coperto dal tuo piano. Conserva il suo account e i suoi atleti."
                  confirmLabel="Rimuovi"
                  onConfirm={() => remove.mutate(m.id)}
                >
                  Rimuovi
                </ConfirmButton>
              </li>
            ))}
          </ul>
        )}
        {rows.length >= seats - 1 ? (
          <p className="text-sm text-muted-foreground">Posti esauriti: per aggiungere un collega aumenta i professionisti nel piano Studio.</p>
        ) : (
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              add.mutate();
            }}
          >
            <Field className="flex-1 min-w-52" label="Email del collega" type="email" required autoComplete="off" value={email} onChange={setEmail} />
            <Button type="submit" disabled={add.isPending || !email.trim()}>Aggiungi</Button>
          </form>
        )}
      </Card>
    </section>
  );
}
