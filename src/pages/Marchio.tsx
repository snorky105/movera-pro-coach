import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus } from "lucide-react";
import { BrandMark } from "@/components/BrandLine";
import { LoadError } from "@/components/LoadError";
import { Page } from "@/components/Page";
import { PageHeader } from "@/components/PageHeader";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { AVATAR_ACCEPT } from "@/lib/account";
import { brandsKey, contrastOnWhite, fetchBrands, logoUrl, MOVERA_COLOR, readable, removeLogo, saveBrand, toRgb, uploadLogo, type Brand } from "@/lib/brand";

/** Nome, logo e colore del professionista: li vedono i suoi atleti e finiscono sui PDF. */
export default function Marchio() {
  const { user } = useAuth();
  const { data, error } = useQuery({ queryKey: brandsKey(user?.id), queryFn: fetchBrands, enabled: !!user });
  const own = data?.find((b) => b.user_id === user?.id) ?? null;
  return (
    <Page width="narrow">
      <PageHeader title="Il tuo marchio" description="I tuoi atleti vedono il tuo nome, il tuo logo e il tuo colore nell'app. Compaiono anche sui PDF che esporti." />
      {error ? <LoadError error={error} /> : !data || !user ? <Skeleton className="h-80" /> : <BrandForm userId={user.id} brand={own} />}
    </Page>
  );
}

function BrandForm({ userId, brand }: { userId: string; brand: Brand | null }) {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(brand?.name ?? "");
  const [color, setColor] = useState(brand?.color ?? null);
  const done = (title: string) => ({
    onSuccess: () => toast({ title }),
    onError: (e: Error) => toast({ title: "Modifica non riuscita", description: e.message, variant: "destructive" as const }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: brandsKey(userId) }),
  });
  const save = useMutation({ mutationFn: () => saveBrand(userId, { name: name.trim() || null, color }), ...done("Marchio salvato") });
  const logo = useMutation({ mutationFn: (file: File) => uploadLogo(userId, file, brand?.logo_path ?? null), ...done("Logo aggiornato") });
  const remove = useMutation({ mutationFn: () => removeLogo(userId, brand!.logo_path!), ...done("Logo rimosso") });
  const busy = logo.isPending || remove.isPending;
  const url = brand?.logo_path ? logoUrl(brand.logo_path) : null;
  const changed = (name.trim() || null) !== (brand?.name ?? null) || color !== (brand?.color ?? null);
  const shown = `rgb(${readable(color ?? MOVERA_COLOR).join(" ")})`;

  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <Card className="space-y-6 p-4 sm:p-6">
        <div className="space-y-2">
          <h2 className="text-sm font-medium">Logo</h2>
          <input
            ref={input}
            type="file"
            accept={AVATAR_ACCEPT}
            className="hidden"
            aria-label="Scegli il logo"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // permette di riscegliere lo stesso file
              if (file) logo.mutate(file);
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>
              <ImagePlus /> {logo.isPending ? "Caricamento..." : url ? "Cambia logo" : "Carica logo"}
            </Button>
            {url && <Button variant="ghost" disabled={busy} onClick={() => remove.mutate()}>Rimuovi</Button>}
          </div>
          <p className="text-xs text-muted-foreground">PNG, JPG o WebP, massimo 2 MB. Si salva subito. Chi ha il link può vederlo.</p>
        </div>
        <form
          className="space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <Field label="Nome" maxLength={60} placeholder="Studio, palestra o il tuo nome" value={name} onChange={setName} />
          <div className="space-y-2">
            <label className="flex items-center gap-3 text-sm font-medium">
              <input type="color" className="h-10 w-14 cursor-pointer rounded-md border border-input bg-background p-1" value={color ?? MOVERA_COLOR} onChange={(e) => setColor(e.target.value)} />
              Colore
            </label>
            {color && <Button type="button" size="sm" variant="ghost" onClick={() => setColor(null)}>Torna al verde di Movera</Button>}
            {color && contrastOnWhite(toRgb(color)) < 5.5 && (
              <p className="text-xs text-muted-foreground">Nell'app e sui PDF lo usiamo un po' più scuro, così il testo bianco sopra si legge.</p>
            )}
          </div>
          <Button type="submit" disabled={!changed || save.isPending}>{save.isPending ? "Salvataggio..." : "Salva marchio"}</Button>
        </form>
      </Card>

      <section aria-label="Anteprima" className="space-y-3">
        <h2 className="text-sm font-medium">Come lo vede l'atleta</h2>
        <div className="overflow-hidden rounded-lg border border-border bg-background">
          <div className="flex min-h-16 flex-col justify-center gap-1 px-4 py-3 text-white" style={{ backgroundColor: shown }}>
            <BrandMark name={name.trim() || (url ? null : "Il tuo nome")} logo={url} />
            <span className="text-xs">con Movera</span>
          </div>
          <div aria-hidden className="space-y-3 p-4">
            <p className="font-display text-lg font-bold">Le mie schede</p>
            <div className="flex items-center gap-3 rounded-md bg-card p-3 text-sm">
              <span className="grid h-8 w-8 place-items-center rounded-full font-bold text-white" style={{ backgroundColor: shown }}>1</span>
              Panca piana, 4 x 8-10
            </div>
            <span className="inline-block rounded-md px-4 py-2 text-sm font-medium text-white" style={{ backgroundColor: shown }}>Salva serie</span>
          </div>
        </div>
      </section>
    </div>
  );
}
