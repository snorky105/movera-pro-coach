import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { HealthNotice } from "@/components/HealthNotice";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { grantHealthConsent } from "@/lib/consent";
import { Page } from "@/components/Page";

/** Sostituisce l'area atleta finché manca il consenso: il menu e l'account restano raggiungibili. */
export default function HealthConsent() {
  const { refreshAccount } = useAuth();
  const [accepted, setAccepted] = useState(false);
  const grant = useMutation({
    mutationFn: grantHealthConsent,
    // La pagina sparisce da sola quando il consenso è stato riletto.
    onSuccess: refreshAccount,
    onError: (e) => toast({ title: "Consenso non salvato", description: e.message, variant: "destructive" }),
  });

  return (
    <Page width="narrow">
      <PageHeader
        title="I tuoi dati sanitari"
        description="Per usare l'area atleta trattiamo dati sulla tua salute. La legge richiede il tuo consenso esplicito."
      />
      <Card className="p-4 sm:p-6 space-y-6">
        <HealthNotice />
        <p className="text-sm text-muted-foreground">
          Il titolare è Movera S.r.l. Trovi tutti i dettagli nell'
          <Link to="/privacy" target="_blank" className="text-primary underline underline-offset-4">informativa sulla privacy</Link>.
        </p>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (accepted) grant.mutate();
          }}
        >
          <div className="flex items-start gap-3 rounded-lg border border-input p-4">
            <Checkbox id="health-consent" checked={accepted} onCheckedChange={(v) => setAccepted(v === true)} className="mt-0.5" />
            <Label htmlFor="health-consent" className="leading-relaxed">
              Acconsento al trattamento dei miei dati relativi alla salute per le finalità descritte, compresa la
              condivisione con i professionisti che accetto.
            </Label>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={!accepted || grant.isPending}>
              {grant.isPending ? "Salvataggio..." : "Do il consenso"}
            </Button>
            <Button variant="ghost" asChild><Link to="/app/account">Non ora, vai al mio account</Link></Button>
          </div>
        </form>
      </Card>
    </Page>
  );
}
