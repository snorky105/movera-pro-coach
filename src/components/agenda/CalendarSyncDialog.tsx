import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { feedLinks, fetchFeedToken } from "@/lib/calendarFeed";

/** Abbonamento al calendario di Movera da Apple Calendar, Google Calendar o altre app. */
export function CalendarSyncDialog({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const key = ["calendar-feed", user?.id];
  const { data: token, error } = useQuery({ queryKey: key, queryFn: () => fetchFeedToken(), staleTime: Infinity });
  const rotate = useMutation({
    mutationFn: () => fetchFeedToken(true),
    onSuccess: (next) => {
      queryClient.setQueryData(key, next);
      toast({ title: "Link rigenerato", description: "Quello vecchio non funziona più: aggiungi di nuovo il calendario." });
    },
    onError: (e) => toast({ title: "Link non rigenerato", description: e.message, variant: "destructive" }),
  });
  const links = token ? feedLinks(token) : null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(links!.https);
      toast({ title: "Link copiato" });
    } catch {
      toast({ title: "Copia non riuscita", description: "Seleziona il link e copialo a mano.", variant: "destructive" });
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Calendario sul telefono</DialogTitle>
          <DialogDescription>
            Allenamenti in programma e appuntamenti compaiono nel tuo calendario e si aggiornano da soli.
          </DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">Errore caricamento: {error.message}</p>}
        {!error && !links && <p className="text-sm text-muted-foreground">Caricamento...</p>}
        {links && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap gap-2">
              <Button asChild><a href={links.webcal}>Apple o altra app</a></Button>
              <Button asChild variant="outline">
                <a href={links.google} target="_blank" rel="noopener noreferrer">Google Calendar</a>
              </Button>
            </div>
            <p className="text-muted-foreground">
              Google Calendar va aggiunto da un browser, meglio se al computer: poi compare anche sul telefono. Google rilegge
              il calendario con i suoi tempi, anche una volta al giorno. Apple di solito entro poche ore.
            </p>
            <div className="space-y-1.5">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Link personale</span>
                <Input readOnly value={links.https} onFocus={(e) => e.target.select()} />
              </label>
              <Button type="button" variant="outline" size="sm" onClick={copy}>Copia link</Button>
            </div>
            <div className="space-y-2 border-t border-border/60 pt-4">
              <p className="text-muted-foreground">
                Chi ha questo link vede i tuoi impegni, con i nomi delle persone. Non contiene note né dati sanitari. Se l'hai
                condiviso per sbaglio, rigeneralo.
              </p>
              <ConfirmButton
                variant="outline"
                size="sm"
                disabled={rotate.isPending}
                title="Rigenerare il link?"
                description="Il link attuale smette subito di funzionare. Dovrai aggiungere di nuovo il calendario su ogni dispositivo."
                confirmLabel="Rigenera link"
                onConfirm={() => rotate.mutate()}
              >
                Rigenera link
              </ConfirmButton>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
