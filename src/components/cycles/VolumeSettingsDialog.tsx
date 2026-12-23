import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { useVolumeRules } from "@/hooks/useVolumeRules";
import { MUSCLES, type Muscle } from "@/lib/muscles";
import { parseNumber, toInput } from "@/lib/numbers";
import { saveVolumeRules, volumeRulesKey, type VolumeRules } from "@/lib/volumeRules";

const MODES = [
  { share: 0, label: "Solo il muscolo principale", hint: "Panca: 1 serie di petto." },
  { share: 0.5, label: "I secondari contano mezza serie", hint: "Panca: 1 serie di petto, mezza di tricipiti e spalle." },
  { share: 1, label: "I secondari contano una serie intera", hint: "Panca: 1 serie di petto, 1 di tricipiti e spalle." },
];

/** Come il coach conta le serie e quante ne vuole per muscolo. Vale per tutti i suoi atleti. */
export function VolumeSettingsDialog() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline"><SlidersHorizontal /> Conteggio serie</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto">
        {open && <SettingsForm onClose={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

type Row = { share: string; min: string; max: string };

function SettingsForm({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const rules = useVolumeRules();
  const queryClient = useQueryClient();
  const preset = MODES.some((m) => m.share === rules.secondary);
  const [custom, setCustom] = useState(!preset);
  const [share, setShare] = useState(toInput(Math.round(rules.secondary * 100)));
  const [rows, setRows] = useState(
    () =>
      Object.fromEntries(
        MUSCLES.map((m) => {
          const own = rules.muscles[m];
          const [min, max] = rules.targets[m] ?? [];
          return [m, { share: own === undefined ? "" : toInput(Math.round(own * 100)), min: toInput(min), max: toInput(max) }];
        }),
      ) as Record<Muscle, Row>,
  );
  const [error, setError] = useState<string | null>(null);
  const setRow = (m: Muscle, patch: Partial<Row>) => setRows((prev) => ({ ...prev, [m]: { ...prev[m], ...patch } }));

  const save = useMutation({
    mutationFn: (next: VolumeRules) => saveVolumeRules(user!.id, next),
    onSuccess: () => {
      toast({ title: "Conteggio aggiornato", description: "Vale per tutte le schede e per tutti i tuoi atleti." });
      onClose();
    },
    onError: (e) => toast({ title: "Conteggio non salvato", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: volumeRulesKey(user?.id) }),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const percent = (text: string) => {
      const n = parseNumber(text);
      return n === null ? null : n >= 0 && n <= 100 ? n / 100 : NaN;
    };
    const secondary = percent(share);
    if (secondary === null || Number.isNaN(secondary)) return setError("La percentuale dei muscoli secondari va da 0 a 100.");
    const next: VolumeRules = { secondary, muscles: {}, targets: {} };
    for (const m of MUSCLES) {
      const own = percent(rows[m].share);
      if (Number.isNaN(own)) return setError(`${m}: la percentuale va da 0 a 100.`);
      if (own !== null) next.muscles[m] = own;
      const min = parseNumber(rows[m].min);
      const max = parseNumber(rows[m].max);
      if (min === null && max === null) continue;
      if (min === null || max === null || !(min >= 0 && max <= 100 && min <= max))
        return setError(`${m}: scrivi un minimo e un massimo di serie, per esempio 10 e 20.`);
      next.targets[m] = [min, max];
    }
    setError(null);
    save.mutate(next);
  };

  return (
    <form onSubmit={submit} noValidate className="min-w-0 space-y-6">
      <DialogHeader>
        <DialogTitle>Come conti le serie</DialogTitle>
        <DialogDescription>Vale per tutte le schede e per tutti i tuoi atleti, che vedono gli stessi numeri.</DialogDescription>
      </DialogHeader>

      <fieldset className="space-y-1">
        <legend className="mb-2 text-sm font-medium">Muscoli secondari</legend>
        {MODES.map((m) => (
          <Option key={m.share} label={m.label} hint={m.hint} checked={!custom && parseNumber(share) === m.share * 100}
            onSelect={() => { setCustom(false); setShare(String(m.share * 100)); }} />
        ))}
        <Option label="Una percentuale tua" checked={custom} onSelect={() => setCustom(true)} />
        {custom && (
          <label className="flex items-center gap-2 pl-8 text-sm">
            <Input className="w-20" inputMode="numeric" aria-label="Percentuale dei muscoli secondari" value={share} onChange={(e) => setShare(e.target.value)} />
            % di una serie
          </label>
        )}
      </fieldset>

      <div>
        <h3 className="text-sm font-medium">Muscolo per muscolo</h3>
        <p className="mb-3 mt-1 text-sm text-muted-foreground">
          Facoltativo. La percentuale vale quando il muscolo è secondario; vuota, segue la scelta qui sopra.
        </p>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="pb-2 font-medium">Muscolo</th>
              <th scope="col" className="pb-2 font-medium">Secondario, %</th>
              <th scope="col" colSpan={2} className="pb-2 font-medium">Serie a settimana, min e max</th>
            </tr>
          </thead>
          <tbody>
            {MUSCLES.map((m) => (
              <tr key={m}>
                <th scope="row" className="py-1 pr-2 text-left font-normal">{m}</th>
                <td className="py-1 pr-3">
                  <Input className="w-16 sm:w-20" inputMode="numeric" aria-label={`${m}: percentuale da secondario`} placeholder={share} value={rows[m].share} onChange={(e) => setRow(m, { share: e.target.value })} />
                </td>
                <td className="py-1 pr-1.5">
                  <Input className="w-14 sm:w-20" inputMode="numeric" aria-label={`${m}: serie minime`} value={rows[m].min} onChange={(e) => setRow(m, { min: e.target.value })} />
                </td>
                <td className="py-1">
                  <Input className="w-14 sm:w-20" inputMode="numeric" aria-label={`${m}: serie massime`} value={rows[m].max} onChange={(e) => setRow(m, { max: e.target.value })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <DialogFooter className="gap-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Annulla</Button>
        <Button type="submit" disabled={save.isPending}>{save.isPending ? "Salvataggio..." : "Salva conteggio"}</Button>
      </DialogFooter>
    </form>
  );
}

function Option({ label, hint, checked, onSelect }: { label: string; hint?: string; checked: boolean; onSelect: () => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-md px-1 py-2 text-sm">
      <input type="radio" name="secondary" className="mt-0.5 h-4 w-4 accent-primary" checked={checked} onChange={onSelect} />
      <span>
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}
