import { useEffect, useState } from "react";
import { AlertCircle, Redo2, Undo2 } from "lucide-react";
import { IconButton } from "@/components/plans/ExerciseEditor";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { useDraft } from "@/hooks/useDraft";
import { formatDate } from "@/lib/dates";

type Props = {
  title: string;
  description: string;
  /** L'ultimo passo è il riepilogo, da cui si attiva. */
  steps: string[];
  step: number;
  onStep: (step: number) => void;
  isWrong: (step: number) => boolean;
  /** Cambia quando il contenuto va letto dall'inizio. */
  page?: string;
  panel: React.RefObject<HTMLElement>;
  aside: React.ReactNode;
  draft: Pick<ReturnType<typeof useDraft>, "dirty" | "stored" | "undo" | "redo" | "canUndo" | "canRedo" | "discard">;
  /** Piano ancora da attivare. */
  isDraft: boolean;
  pending: boolean;
  onSubmit: (activate: boolean) => void;
  onClose: () => void;
  children: React.ReactNode;
};

/** Cornice a tutta pagina degli editor: passi, annulla e ripristina, bozza, salvataggio. */
export function EditorShell({
  title, description, steps, step, onStep, isWrong, page, panel, aside, draft, isDraft, pending, onSubmit, onClose, children,
}: Props) {
  const [closing, setClosing] = useState(false);
  const review = steps.length - 1;
  const kept = draft.stored?.ok !== false;
  useEffect(() => {
    const scroller = panel.current?.closest("[data-scroll]");
    if (scroller) scroller.scrollTop = 0;
  }, [panel, step, page]);

  const close = () => {
    if (pending) return;
    if (draft.dirty) setClosing(true);
    else onClose();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const key = e.key.toLowerCase();
    const target = e.target as Element;
    // Le finestre aperte da qui, e i campi che non fanno parte della scheda, hanno il proprio annulla.
    if (!(e.ctrlKey || e.metaKey) || !["z", "y"].includes(key) || !e.currentTarget.contains(target) || target.closest("[data-own-undo]")) return;
    e.preventDefault();
    if (key === "y" || e.shiftKey) draft.redo();
    else draft.undo();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent
        className="flex h-[100dvh] max-w-none flex-col gap-0 p-0 sm:h-[94vh] sm:max-w-6xl"
        // Un clic fuori non deve chiudere il lavoro.
        onInteractOutside={(e) => e.preventDefault()}
        // Esc chiude prima l'elenco dei suggerimenti, se è aperto.
        onEscapeKeyDown={(e) => e.target instanceof Element && e.target.matches('[role="combobox"][aria-expanded="true"]') && e.preventDefault()}
        onKeyDown={onKeyDown}
      >
        <DialogHeader className="space-y-1 px-4 pb-3 pr-12 pt-4 text-left sm:px-6">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <nav aria-label="Passi" className="border-b border-border/60 px-1 sm:px-4">
          <ol className="flex overflow-x-auto">
            {steps.map((name, n) => (
              <li key={name}>
                <button
                  type="button"
                  aria-current={step === n ? "step" : undefined}
                  className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-2 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-4 ${step === n ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                  onClick={() => onStep(n)}
                >
                  {name}
                  {isWrong(n) && <AlertCircle className="h-4 w-4 text-destructive" aria-label="da correggere" />}
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <div data-scroll className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
            <section ref={panel} tabIndex={-1} aria-label={steps[step]} className="min-w-0 space-y-5 outline-none">
              {children}
            </section>
            {aside}
          </div>
        </div>

        <footer className="flex flex-wrap items-center gap-2 border-t border-border/60 px-4 py-3 sm:px-6">
          <IconButton label="Annulla modifica" disabled={!draft.canUndo} onClick={draft.undo}>
            <Undo2 className="h-4 w-4" />
          </IconButton>
          <IconButton label="Ripristina modifica" disabled={!draft.canRedo} onClick={draft.redo}>
            <Redo2 className="h-4 w-4" />
          </IconButton>
          {draft.stored && (
            <p className={`hidden text-xs sm:block ${kept ? "text-muted-foreground" : "text-destructive"}`}>
              {kept
                ? `Bozza su questo dispositivo, ${formatDate(new Date(draft.stored.at).toISOString(), "HH:mm")}`
                : "Bozza non conservata: salva prima di chiudere"}
            </p>
          )}
          <div className="ml-auto flex gap-2">
            <Button variant={step === review && !isDraft ? "default" : "outline"} onClick={() => onSubmit(false)} disabled={pending}>
              {pending ? "Salvataggio..." : isDraft ? "Salva bozza" : "Salva"}
            </Button>
            {step < review && <Button onClick={() => onStep(step + 1)}>Avanti</Button>}
            {step === review && isDraft && <Button onClick={() => onSubmit(true)} disabled={pending}>Salva e attiva</Button>}
          </div>
        </footer>

        <AlertDialog open={closing} onOpenChange={setClosing}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Chiudere senza salvare?</AlertDialogTitle>
              <AlertDialogDescription>
                {kept
                  ? "La bozza resta su questo dispositivo e la ritrovi riaprendo l'editor. Le modifiche non sono ancora salvate."
                  : "Su questo dispositivo non c'è spazio per la bozza: chiudendo, le modifiche si perdono."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="gap-2 sm:gap-0">
              <AlertDialogCancel>Continua a scrivere</AlertDialogCancel>
              <Button
                variant="ghost"
                className="text-destructive"
                onClick={() => {
                  draft.discard();
                  onClose();
                }}
              >
                Scarta le modifiche
              </Button>
              {kept && <AlertDialogAction onClick={onClose}>Chiudi e tieni la bozza</AlertDialogAction>}
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
