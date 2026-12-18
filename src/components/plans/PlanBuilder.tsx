import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Plus, Redo2, Undo2 } from "lucide-react";
import { CopyDaysDialog } from "@/components/plans/CopyDaysDialog";
import { DayEditor } from "@/components/plans/DayEditor";
import { DaysStep } from "@/components/plans/DaysStep";
import { IconButton } from "@/components/plans/ExerciseEditor";
import { PlanFields } from "@/components/plans/PlanFields";
import { PlanSportSelect } from "@/components/plans/PlanSportSelect";
import { PlanSummary } from "@/components/plans/PlanSummary";
import { WorkoutPlanView } from "@/components/plans/WorkoutPlanView";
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
import { useAuth } from "@/hooks/useAuth";
import { useDraft } from "@/hooks/useDraft";
import { useExerciseSearch } from "@/hooks/useExerciseSearch";
import { useSports } from "@/hooks/useSports";
import { toast } from "@/hooks/use-toast";
import type { Json } from "@/integrations/supabase/types";
import { formatDate, toDay } from "@/lib/dates";
import type { EditorState } from "@/lib/editorState";
import { DEFAULTS, recentKey } from "@/lib/exerciseSearch";
import { headerError, headerOf, headerPayload, type PlanHeader } from "@/lib/planForm";
import { setPlanStatus, type PlanStatus } from "@/lib/plans";
import {
  blockErrors,
  blockTips,
  buildBlocks,
  copyBlock,
  copyBlocks,
  isEmptyDay,
  newBlock,
  toForm,
  type BlockData,
  type BlockForm,
  type ExerciseForm,
  type Issue,
} from "@/lib/workoutForm";

type Values = ReturnType<typeof headerPayload> & { sport: string | null; blocks: Json };
export type PlanBuilderProps = {
  title: string;
  description: string;
  queryKey: unknown[];
  initial?: Parameters<typeof headerOf>[0] & { sport: string | null; blocks: BlockData[] };
  /** L'atleta scrive per sé: può indicare i carichi e non ha i modelli. */
  own?: boolean;
  /** Assenti per i modelli, che non hanno nemmeno le date. */
  athleteId?: string;
  status?: PlanStatus;
  /** Restituisce l'id della scheda salvata. */
  save: (values: Values) => Promise<string | null>;
  onClose: () => void;
  storageKey: string;
  base: string;
  restored?: EditorState;
};

const STEPS = ["Impostazioni", "Giorni", "Esercizi", "Riepilogo"];
const [SETTINGS, DAYS, EXERCISES, REVIEW] = [0, 1, 2, 3];
const stepOf = (issue: Issue) => (issue.field === "title" ? DAYS : EXERCISES);

/** Editor di schede e modelli, in quattro passi liberi. */
export function PlanBuilder({
  title, description, queryKey, initial, own = false, athleteId, status, save, onClose, storageKey, base, restored,
}: PlanBuilderProps) {
  const queryClient = useQueryClient();
  const userId = useAuth().user?.id;
  const draft = useDraft<EditorState>(() => ({
    header: initial ? headerOf(initial) : { ...headerOf(), title: `${athleteId ? "Scheda" : "Modello"} del ${formatDate(toDay(new Date()))}` },
    sport: initial?.sport ?? null,
    blocks: toForm(initial?.blocks),
    defaults: DEFAULTS,
  }), { storageKey, base, restored });
  const { header, sport, blocks, defaults } = draft.state;
  // Chi modifica una scheda vuole arrivare subito agli esercizi.
  const [step, setStep] = useState(initial || restored ? EXERCISES : SETTINGS);
  const [dayKey, setDayKey] = useState(blocks[0]?.key);
  const day = blocks.find((b) => b.key === dayKey) ?? blocks[0];
  const [closing, setClosing] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const [goingTo, setGoingTo] = useState<Issue | null>(null);

  const search = useExerciseSearch({ sport, athleteId: athleteId ?? null, withLoad: own });
  const proposed = { defaults, defaultKind: useSports().kindOf(sport) };

  const setBlocks = (change: (blocks: BlockForm[]) => BlockForm[], tag?: string) =>
    draft.update((s) => ({ ...s, blocks: change(s.blocks) }), tag);
  const inDay = (key: string, change: (e: ExerciseForm[]) => ExerciseForm[]) => (s: EditorState) => ({
    ...s,
    blocks: s.blocks.map((b) => (b.key === key ? { ...b, exercises: change(b.exercises) } : b)),
  });
  const addDay = (added: BlockForm) => {
    setBlocks((p) => [...p, added]);
    setDayKey(added.key);
  };

  const problem = headerError(header);
  const errors = blockErrors(blocks);
  const issues = [...errors, ...blockTips(blocks)];
  const isWrong = (n: number) => (n === SETTINGS ? !!problem : errors.some((e) => stepOf(e) === n));

  const go = (n: number) => {
    setStep(n);
    panel.current?.focus();
  };
  const goTo = (issue: Issue) => {
    setStep(stepOf(issue));
    setDayKey(issue.block);
    setGoingTo(issue);
  };
  // Ogni passo e ogni giorno si leggono dall'inizio.
  const shownDay = day?.key;
  useEffect(() => {
    const scroller = panel.current?.closest("[data-scroll]");
    if (scroller) scroller.scrollTop = 0;
  }, [step, shownDay]);
  // Dopo aver mostrato il passo giusto, il cursore va sul campo da correggere.
  useEffect(() => {
    if (!goingTo) return;
    const field = goingTo.level === "error" ? panel.current?.querySelector<HTMLElement>('[aria-invalid="true"]') : null;
    (field ?? panel.current)?.focus();
    setGoingTo(null);
  }, [goingTo]);

  const mutation = useMutation({
    mutationFn: async ({ values, activate }: { values: Values; activate: boolean }) => {
      const id = await save(values);
      if (!activate || !id) return "saved" as const;
      // La scheda ormai esiste: se non si attiva non va salvata di nuovo, o ce ne sarebbero due.
      try {
        await setPlanStatus("workout_plans", id, "active");
        return "active" as const;
      } catch {
        return "inactive" as const;
      }
    },
    onSuccess: (outcome) => {
      if (outcome === "inactive")
        toast({ title: "Salvata, ma non attivata", description: "È tra le bozze: premi Attiva nell'elenco.", variant: "destructive" });
      else toast({ title: outcome === "saved" ? "Salvato" : own ? "Scheda attivata" : "Scheda attivata: ora l'atleta la vede" });
      draft.discard();
      queryClient.invalidateQueries({ queryKey });
      queryClient.invalidateQueries({ queryKey: recentKey(userId) });
      onClose();
    },
    onError: (e) => toast({ title: "Salvataggio non riuscito", description: e.message, variant: "destructive" }),
  });
  const submit = (activate = false) => {
    const message = problem ?? errors[0]?.message;
    if (message) {
      if (problem) go(SETTINGS);
      else goTo(errors[0]);
      toast({ title: "Controlla i dati", description: message, variant: "destructive" });
      return;
    }
    mutation.mutate({ values: { ...headerPayload(header), sport, blocks: buildBlocks(blocks).blocks! }, activate });
  };

  const close = () => {
    if (mutation.isPending) return;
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

  const isDraft = status === "draft";
  const kept = draft.stored?.ok !== false;
  const built = step === REVIEW && !errors.length ? (buildBlocks(blocks).blocks as unknown as BlockData[]) : null;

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
            {STEPS.map((name, n) => (
              <li key={name}>
                <button
                  type="button"
                  aria-current={step === n ? "step" : undefined}
                  className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-2 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-4 ${step === n ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                  onClick={() => go(n)}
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
            <section ref={panel} tabIndex={-1} aria-label={STEPS[step]} className="min-w-0 space-y-5 outline-none">
              {step === SETTINGS && (
                <>
                  <PlanFields
                    value={header}
                    dates={!!athleteId}
                    error={problem}
                    onChange={(next) => {
                      const field = (Object.keys(next) as (keyof PlanHeader)[]).find((k) => next[k] !== header[k]);
                      draft.update((s) => ({ ...s, header: next }), `testata-${field}`);
                    }}
                  />
                  <PlanSportSelect value={sport} onChange={(next) => draft.update((s) => ({ ...s, sport: next }))} />
                  <p className="text-sm text-muted-foreground">Puoi anche andare avanti e completare questi dati dopo.</p>
                </>
              )}
              {step === DAYS && (
                <DaysStep blocks={blocks} issues={errors} onChange={setBlocks}>
                  <CopyDaysDialog
                    athleteId={athleteId ?? null}
                    withTemplates={!own}
                    onPick={(source) =>
                      draft.update((s) => {
                        const copied = toForm(copyBlocks(source.blocks));
                        return { ...s, sport: s.sport ?? source.sport, blocks: s.blocks.every(isEmptyDay) ? copied : [...s.blocks, ...copied] };
                      })
                    }
                  />
                </DaysStep>
              )}
              {step === EXERCISES && (
                <>
                  <nav aria-label="Giorni" className="flex gap-1.5 overflow-x-auto px-0.5 pb-3 pt-0.5">
                    {blocks.map((b, i) => (
                      <Button
                        key={b.key}
                        type="button"
                        size="sm"
                        variant={b.key === day?.key ? "default" : "outline"}
                        aria-current={b.key === day?.key ? "true" : undefined}
                        onClick={() => setDayKey(b.key)}
                      >
                        {b.title.trim() || `Giorno ${i + 1}`}
                        {errors.some((e) => e.block === b.key) && <AlertCircle className="ml-1.5 h-4 w-4" aria-label="da correggere" />}
                      </Button>
                    ))}
                    <IconButton label="Aggiungi giorno" className="h-9 w-9 shrink-0" onClick={() => addDay(newBlock(blocks.length + 1))}>
                      <Plus className="h-4 w-4" />
                    </IconButton>
                  </nav>
                  {day && (
                    <DayEditor
                      key={day.key}
                      block={day}
                      sport={sport}
                      withLoad={own}
                      issues={issues}
                      search={search}
                      proposed={proposed}
                      onDefaults={(patch) => draft.update((s) => ({ ...s, defaults: { ...s.defaults, ...patch } }), `proposti-${Object.keys(patch)}`)}
                      onChange={(change, tag) => draft.update(inDay(day.key, change), tag)}
                      onAmend={(change) => draft.amend(inDay(day.key, change))}
                      onNotes={(notes) => setBlocks((p) => p.map((b) => (b.key === day.key ? { ...b, notes } : b)), `note-${day.key}`)}
                      onDuplicate={() => addDay(copyBlock(day, blocks.length + 1))}
                    />
                  )}
                </>
              )}
              {step === REVIEW && (
                <>
                  <h3 className="font-display text-xl font-bold">{header.title.trim() || "Senza titolo"}</h3>
                  {problem && <p className="text-sm text-destructive">{problem}</p>}
                  {built ? (
                    <WorkoutPlanView plan={{ blocks: built }} />
                  ) : (
                    <div>
                      <p className="mb-2 text-sm font-medium">Da correggere prima di salvare</p>
                      <ul className="space-y-1.5">
                        {errors.map((e, i) => (
                          <li key={i}>
                            <Button type="button" variant="link" className="h-auto whitespace-normal p-0 text-left text-destructive" onClick={() => goTo(e)}>
                              {e.message}
                            </Button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </section>
            <PlanSummary
              blocks={blocks}
              issues={issues}
              onIssue={goTo}
              onOpen={(key) => {
                setDayKey(key);
                go(EXERCISES);
              }}
            />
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
            <Button variant={step === REVIEW && !isDraft ? "default" : "outline"} onClick={() => submit()} disabled={mutation.isPending}>
              {mutation.isPending ? "Salvataggio..." : isDraft ? "Salva bozza" : "Salva"}
            </Button>
            {step < REVIEW && <Button onClick={() => go(step + 1)}>Avanti</Button>}
            {step === REVIEW && isDraft && <Button onClick={() => submit(true)} disabled={mutation.isPending}>Salva e attiva</Button>}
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
