import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

/** Sceglie un modello da cui iniziare la scheda o il piano di un atleta. */
export function TemplatePicker<T extends { id: string; title: string }>({ queryKey, queryFn, hint, empty, onPick }: {
  queryKey: unknown[];
  queryFn: () => Promise<T[]>;
  hint: (template: T) => string | null;
  /** Dove creare il primo modello. */
  empty: React.ReactNode;
  onPick: (template: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const { data, isPending, error } = useQuery({ queryKey, queryFn, enabled: open });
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
            {empty}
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
                  {hint(t) && <span className="text-xs font-normal text-muted-foreground">{hint(t)}</span>}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
