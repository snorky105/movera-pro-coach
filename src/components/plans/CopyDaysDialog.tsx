import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useTemplates } from "@/hooks/useTemplates";
import { fetchWorkoutPlans, plansKey, STATUS_LABELS } from "@/lib/plans";
import type { BlockData } from "@/lib/workoutForm";

type Source = { id: string; title: string; hint: string; sport: string | null; blocks: BlockData[] };

/** Giorni da copiare: dai modelli del coach o dalle altre schede dello stesso atleta. */
export function CopyDaysDialog({ athleteId, withTemplates, onPick }: {
  athleteId: string | null;
  withTemplates: boolean;
  onPick: (source: Pick<Source, "blocks" | "sport">) => void;
}) {
  const [open, setOpen] = useState(false);
  const templates = useTemplates(open && withTemplates);
  const plans = useQuery({
    queryKey: plansKey("workout_plans", athleteId ?? undefined),
    queryFn: () => fetchWorkoutPlans(athleteId!),
    enabled: open && !!athleteId,
  });
  const days = (n: number) => `${n} ${n === 1 ? "giorno" : "giorni"}`;
  const error = templates.error ?? plans.error;
  const lists: [string, Source[]][] = [
    ["Modelli", (withTemplates ? (templates.data ?? []) : []).map((t) => ({ ...t, hint: days(t.blocks.length) }))],
    [withTemplates ? "Schede di questo atleta" : "Le tue schede", (athleteId ? (plans.data ?? []) : []).map((p) => ({ ...p, hint: `${STATUS_LABELS[p.status]}, ${days(p.blocks.length)}` }))],
  ];
  const loading = open && ((withTemplates && templates.isPending) || (!!athleteId && plans.isPending));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="gap-1.5"><Copy className="h-4 w-4" /> Copia giorni</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Copia giorni</DialogTitle>
          <DialogDescription>Si aggiungono a quelli che hai già scritto. L'originale non cambia.</DialogDescription>
        </DialogHeader>
        {error && <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>}
        {loading && !error && <p className="text-sm text-muted-foreground">Caricamento...</p>}
        {!loading && !error && lists.every(([, items]) => !items.length) && (
          <p className="text-sm text-muted-foreground">Non c'è ancora niente da copiare.</p>
        )}
        {lists.map(([title, items]) => items.length > 0 && (
          <section key={title} aria-label={title}>
            <h3 className="mb-2 text-sm font-medium">{title}</h3>
            <ul className="space-y-2">
              {items.map((s) => (
                <li key={s.id}>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-auto w-full justify-between gap-3 whitespace-normal py-3 text-left"
                    onClick={() => {
                      onPick(s);
                      setOpen(false);
                    }}
                  >
                    <span>{s.title}</span>
                    <span className="text-xs font-normal text-muted-foreground">{s.hint}</span>
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
}
