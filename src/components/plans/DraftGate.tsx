import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import { formatDate } from "@/lib/dates";
import { draftKey, readDraft, removeDraft } from "@/lib/drafts";

type Props<T> = {
  /** Riconosce la bozza sul dispositivo. */
  scope: string;
  /** Esiste già una versione salvata. */
  saved: boolean;
  /** La versione salvata, per accorgersi se nel frattempo è cambiata. */
  source: unknown;
  valid: (state: unknown) => state is T;
  /** Titolo e quantità, es. ["Massa", "12 esercizi"]. */
  describe: (state: T) => [string, string];
  onClose: () => void;
  children: (props: { storageKey: string; base: string; restored?: T }) => React.ReactNode;
};

/** Se c'è una bozza non salvata chiede prima se riprenderla: nessuna delle due versioni si perde per sbaglio. */
export function DraftGate<T>({ scope, saved, source, valid, describe, onClose, children }: Props<T>) {
  const storageKey = draftKey(useAuth().user?.id ?? "", scope);
  const [base] = useState(() => JSON.stringify(source ?? null));
  const [found, setFound] = useState(() => readDraft(storageKey, valid));
  const [restored, setRestored] = useState<T>();
  if (!found) return <>{children({ storageKey, base, restored })}</>;

  const { state, at } = found;
  const [title, amount] = describe(state);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Hai una bozza non salvata</DialogTitle>
          <DialogDescription>
            "{title.trim() || "Senza titolo"}", {amount},
            del {formatDate(new Date(at).toISOString(), "d MMM, HH:mm")}.
            {saved && found.base !== base && " Nel frattempo la versione salvata è cambiata: se riprendi la bozza e salvi, la sostituisci."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            variant="outline"
            onClick={() => {
              removeDraft(storageKey);
              setFound(null);
            }}
          >
            {saved ? "Scarta e apri quella salvata" : "Scarta e ricomincia"}
          </Button>
          <Button
            onClick={() => {
              setRestored(() => state);
              setFound(null);
            }}
          >
            Riprendi la bozza
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
