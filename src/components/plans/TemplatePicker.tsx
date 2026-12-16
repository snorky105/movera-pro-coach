import { useState } from "react";
import { Copy } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useSports } from "@/hooks/useSports";
import { useTemplates } from "@/hooks/useTemplates";
import type { WorkoutTemplate } from "@/lib/templates";

/** Sceglie un modello da cui iniziare la scheda di un atleta. */
export function TemplatePicker({ onPick }: { onPick: (template: WorkoutTemplate) => void }) {
  const [open, setOpen] = useState(false);
  const { data, isPending, error } = useTemplates(open);
  const { nameOf } = useSports();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-1.5"><Copy className="h-4 w-4" /> Da modello</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Scegli un modello</DialogTitle>
          <DialogDescription>Potrai adattarlo all'atleta prima di salvare.</DialogDescription>
        </DialogHeader>
        {error ? (
          <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>
        ) : isPending ? (
          <p className="text-sm text-muted-foreground">Caricamento...</p>
        ) : data.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nessun modello. Creane uno in <Link className="underline" to="/app/coach/modelli">Modelli di scheda</Link>{" "}
            oppure usa "Salva come modello" su una scheda esistente.
          </p>
        ) : (
          <ul className="space-y-2">
            {data.map((t) => (
              <li key={t.id}>
                <Button
                  variant="outline"
                  className="w-full h-auto py-3 justify-between gap-3 whitespace-normal text-left"
                  onClick={() => {
                    setOpen(false);
                    onPick(t);
                  }}
                >
                  <span>{t.title}</span>
                  {t.sport && <span className="text-xs font-normal text-muted-foreground">{nameOf(t.sport)}</span>}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
