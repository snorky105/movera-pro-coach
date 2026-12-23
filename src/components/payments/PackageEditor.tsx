import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import type { AssignmentType } from "@/lib/assignments";
import { parseNumber } from "@/lib/numbers";
import { MAX_COUNT, PERIODS, priceText, savePackage, type Package, type Unit } from "@/lib/payments";

const preset = (p?: Package) => (!p ? "1" : p.period_unit === "month" && PERIODS.some((x) => x.months === p.period_count) ? String(p.period_count) : "custom");

export function PackageEditor({ type, item, onClose }: { type: AssignmentType; item?: Package; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(item?.title ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [price, setPrice] = useState(item ? String(item.amount_cents / 100).replace(".", ",") : "");
  const [period, setPeriod] = useState(preset(item));
  const [length, setLength] = useState(item ? String(item.period_count) : "8");
  const [unit, setUnit] = useState<Unit>(item ? (item.period_unit as Unit) : "week");
  const [renews, setRenews] = useState(item?.renews ?? true);
  const [tried, setTried] = useState(false);

  const custom = period === "custom";
  const period_unit: Unit = custom ? unit : "month";
  const period_count = custom ? parseNumber(length) ?? NaN : Number(period);
  const amount_cents = Math.round((parseNumber(price) ?? NaN) * 100);
  const errors = {
    title: title.trim() ? "" : "Scrivi un nome.",
    price: amount_cents >= 100 && amount_cents <= 1_000_000 ? "" : "Inserisci un prezzo tra 1 e 10.000 €.",
    length: Number.isInteger(period_count) && period_count >= 1 && period_count <= MAX_COUNT[period_unit] ? "" : `Inserisci un numero intero tra 1 e ${MAX_COUNT[period_unit]}.`,
  };
  const valid = !errors.title && !errors.price && !errors.length;
  const values = { title: title.trim(), description: description.trim() || null, amount_cents, period_unit, period_count, renews };

  const save = useMutation({
    mutationFn: () => savePackage(item?.id, type, values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["payments"] });
      toast({ title: "Pacchetto salvato" });
      onClose();
    },
    onError: (e) => toast({ title: "Pacchetto non salvato", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{item ? "Modifica pacchetto" : "Nuovo pacchetto"}</DialogTitle>
          <DialogDescription>
            {item ? "Le modifiche valgono per i prossimi acquisti: chi l'ha già comprato resta alle condizioni di prima." : "Lo vedono solo gli atleti che segui."}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-5" noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (valid) save.mutate(); }}>
          <Field label="Nome" value={title} onChange={setTitle} maxLength={100} placeholder="Coaching online" error={tried ? errors.title : ""} />
          <label className="block space-y-1.5">
            <span className="text-xs font-medium">Cosa comprende (facoltativo)</span>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={3} />
          </label>
          <fieldset>
            <legend className="mb-2 text-xs font-medium">Durata</legend>
            <RadioGroup value={period} onValueChange={setPeriod} className="grid-cols-2 sm:grid-cols-3">
              {[...PERIODS.map((p) => ({ id: String(p.months), label: p.label as string })), { id: "custom", label: "Personalizzata" }].map((p) => (
                <Label key={p.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md border border-border px-3 font-normal has-[[data-state=checked]]:border-primary">
                  <RadioGroupItem value={p.id} /> {p.label}
                </Label>
              ))}
            </RadioGroup>
            {custom && (
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <Field className="w-28" label="Quanto dura" inputMode="numeric" value={length} onChange={setLength} />
                <div role="group" aria-label="Unità di tempo" className="flex gap-2">
                  {([["week", "Settimane"], ["month", "Mesi"]] as const).map(([id, label]) => (
                    <Button key={id} type="button" variant={unit === id ? "default" : "outline"} aria-pressed={unit === id} onClick={() => setUnit(id)}>{label}</Button>
                  ))}
                </div>
                {tried && errors.length && <p className="w-full text-xs text-destructive">{errors.length}</p>}
              </div>
            )}
          </fieldset>
          <Field label="Prezzo totale in euro, quello che paga l'atleta" inputMode="decimal" value={price} onChange={setPrice} error={tried ? errors.price : ""} />
          <fieldset>
            <legend className="mb-2 text-xs font-medium">Alla scadenza</legend>
            <RadioGroup value={renews ? "si" : "no"} onValueChange={(v) => setRenews(v === "si")}>
              <Label className="flex min-h-9 cursor-pointer items-center gap-2.5 font-normal"><RadioGroupItem value="si" /> Si rinnova da solo, finché uno dei due disdice</Label>
              <Label className="flex min-h-9 cursor-pointer items-center gap-2.5 font-normal"><RadioGroupItem value="no" /> Finisce: l'atleta decide se ricomprarlo</Label>
            </RadioGroup>
          </fieldset>
          {!errors.price && !errors.length && <p className="text-sm">L'atleta paga <strong>{priceText(values)}</strong>.</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Annulla</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Salvataggio..." : "Salva pacchetto"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
