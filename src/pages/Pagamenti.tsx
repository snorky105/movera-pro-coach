import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useLocation, useSearchParams } from "react-router-dom";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LoadError } from "@/components/LoadError";
import { Page } from "@/components/Page";
import { PageHeader } from "@/components/PageHeader";
import { AthletePaymentList } from "@/components/payments/AthletePaymentList";
import { PackageEditor } from "@/components/payments/PackageEditor";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import type { AssignmentType } from "@/lib/assignments";
import { callPayments, deletePackage, fetchPackages, fetchPaymentAccount, openStripe, paymentsKey, priceText, saveUnpaidRule, type Package } from "@/lib/payments";

const onError = (e: Error) => toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" });

/** Area del professionista: conto, pacchetti, regola per chi non paga e situazione degli atleti. */
export default function Pagamenti() {
  const { user } = useAuth();
  const area = useLocation().pathname.startsWith("/app/nutrizione") ? "nutrizione" : "coach";
  const type: AssignmentType = area === "coach" ? "coaching" : "nutrition";
  const account = useQuery({ queryKey: paymentsKey(user?.id, "account"), queryFn: () => fetchPaymentAccount(user!.id), enabled: !!user });
  return (
    <Page width="narrow">
      <PageHeader title="Pagamenti" description="I tuoi atleti ti pagano da qui, direttamente sul tuo conto. Movera non trattiene commissioni." />
      {account.error ? <LoadError error={account.error} /> : !user || account.isPending ? <Skeleton className="h-60" /> : (
        <div className="space-y-10">
          <Account area={area} account={account.data} />
          <Packages userId={user.id} type={type} ready={!!account.data?.charges_enabled} />
          <section aria-label="Atleti">
            <h2 className="mb-3 font-display text-xl font-bold">Atleti</h2>
            <UnpaidRule userId={user.id} account={account.data} type={type} />
            <AthletePaymentList userId={user.id} type={type} />
          </section>
        </div>
      )}
    </Page>
  );
}

type AccountRow = Awaited<ReturnType<typeof fetchPaymentAccount>>;

function Account({ area, account }: { area: "coach" | "nutrizione"; account: AccountRow }) {
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const connect = useMutation({ mutationFn: () => openStripe({ action: "connect", area }), onError });
  const { mutate: check, isPending: checking } = useMutation({
    mutationFn: () => callPayments({ action: "status" }),
    onError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["payments"] }),
  });
  // Al ritorno da Stripe lo stato si rilegge subito, senza aspettare il suo avviso.
  const returned = params.has("esito");
  const asked = useRef(false);
  useEffect(() => {
    if (!returned || asked.current) return;
    asked.current = true;
    check();
  }, [returned, check]);

  const started = !!account?.stripe_account_id;
  const [title, text] = account?.charges_enabled
    ? ["Puoi ricevere pagamenti", "Incassi, rimborsi e dati bancari li gestisci dal tuo pannello Stripe. La fattura all'atleta la emetti tu."]
    : started && account.details_submitted
      ? ["Stripe sta controllando i tuoi dati", "Di solito bastano pochi minuti. Se manca qualcosa, Stripe te lo chiede nella stessa pagina."]
      : started
        ? ["Manca ancora qualcosa", "Completa i dati su Stripe per poter ricevere pagamenti."]
        : ["Collega il tuo conto", "I pagamenti passano da Stripe: ti chiede i dati dell'attività e l'IBAN. I suoi costi per ogni pagamento sono a tuo carico."];
  return (
    <Card role="region" aria-label="Il tuo conto" className="p-4 sm:p-6">
      <h2 className="font-display text-xl font-bold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{text}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {account?.charges_enabled ? (
          <Button variant="outline" asChild><a href="https://dashboard.stripe.com/" target="_blank" rel="noreferrer">Apri Stripe</a></Button>
        ) : (
          <>
            <Button disabled={connect.isPending} onClick={() => connect.mutate()}>
              {connect.isPending ? "Apertura..." : started ? "Continua su Stripe" : "Collega Stripe"}
            </Button>
            {started && <Button variant="outline" disabled={checking} onClick={() => check()}>{checking ? "Controllo..." : "Controlla di nuovo"}</Button>}
          </>
        )}
      </div>
    </Card>
  );
}

function Packages({ userId, type, ready }: { userId: string; type: AssignmentType; ready: boolean }) {
  const queryClient = useQueryClient();
  const { data, error } = useQuery({ queryKey: paymentsKey(userId, "packages", type), queryFn: () => fetchPackages(userId, type) });
  const [editing, setEditing] = useState<{ item?: Package } | null>(null);
  const remove = useMutation({
    mutationFn: deletePackage,
    onSuccess: () => toast({ title: "Pacchetto eliminato" }),
    onError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["payments"] }),
  });
  return (
    <section aria-label="Pacchetti">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold">Pacchetti</h2>
        <Button size="sm" className="gap-1.5" onClick={() => setEditing({})}><Plus className="h-4 w-4" /> Nuovo pacchetto</Button>
      </div>
      {!ready && !!data?.length && <p className="mb-3 text-sm text-muted-foreground">Gli atleti li vedranno quando il conto sarà attivo.</p>}
      {error ? <LoadError error={error} /> : !data ? <Skeleton className="h-24" /> : !data.length ? (
        <p className="text-sm text-muted-foreground">Crea il primo: mensile, trimestrale, semestrale, annuale o della durata che vuoi.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {data.map((p) => (
            <li key={p.id} aria-label={p.title} className="flex flex-wrap items-start gap-3 p-4">
              <div className="min-w-0 flex-1 basis-60">
                <p className="break-words font-medium">{p.title}</p>
                <p className="text-sm">{priceText(p)}{p.renews ? ", si rinnova da solo" : ", pagamento unico"}</p>
                {p.description && <p className="mt-1 whitespace-pre-line break-words text-sm text-muted-foreground">{p.description}</p>}
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setEditing({ item: p })}>Modifica</Button>
                <ConfirmButton
                  size="sm" variant="ghost" disabled={remove.isPending}
                  title="Eliminare il pacchetto?"
                  description={`"${p.title}" non sarà più in vendita. Chi l'ha già comprato lo mantiene, rinnovi compresi.`}
                  confirmLabel="Elimina"
                  onConfirm={() => remove.mutate(p.id)}
                >
                  Elimina
                </ConfirmButton>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && <PackageEditor type={type} item={editing.item} onClose={() => setEditing(null)} />}
    </section>
  );
}

function UnpaidRule({ userId, account, type }: { userId: string; account: AccountRow; type: AssignmentType }) {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (rule: "notify" | "block") => saveUnpaidRule(userId, !!account, rule),
    onSuccess: () => toast({ title: "Regola salvata" }),
    onError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["payments"] }),
  });
  const what = type === "coaching" ? "le tue schede" : "i tuoi piani";
  return (
    <Card className="mb-4 p-4">
      <fieldset disabled={save.isPending}>
        <legend className="float-left mb-2 w-full font-medium">Se un atleta non paga</legend>
        <RadioGroup className="clear-both" value={save.isPending ? save.variables : account?.on_unpaid ?? "notify"} onValueChange={(v) => save.mutate(v as "notify" | "block")}>
          <Label className="flex min-h-9 cursor-pointer items-center gap-2.5 font-normal"><RadioGroupItem value="notify" /> Avvisami soltanto</Label>
          <Label className="flex min-h-9 cursor-pointer items-center gap-2.5 font-normal"><RadioGroupItem value="block" /> Blocca {what} 3 giorni dopo la scadenza</Label>
        </RadioGroup>
      </fieldset>
      <p className="mt-2 text-xs text-muted-foreground">
        Il blocco automatico vale per chi ha già comprato un pacchetto da qui. Per ogni atleta puoi scegliere diversamente.
      </p>
    </Card>
  );
}
