import { useEffect, useRef, useState } from "react";
import { AlertCircle, Plus } from "lucide-react";
import { CopyDaysDialog } from "@/components/plans/CopyDaysDialog";
import { DayEditor } from "@/components/plans/DayEditor";
import { DaysStep } from "@/components/plans/DaysStep";
import { EditorShell } from "@/components/plans/EditorShell";
import { IconButton } from "@/components/plans/ExerciseEditor";
import { PlanFields } from "@/components/plans/PlanFields";
import { PlanSportSelect } from "@/components/plans/PlanSportSelect";
import { PlanSummary } from "@/components/plans/PlanSummary";
import { WorkoutPlanView } from "@/components/plans/WorkoutPlanView";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useDraft } from "@/hooks/useDraft";
import { useExerciseSearch } from "@/hooks/useExerciseSearch";
import { useSavePlan } from "@/hooks/useSavePlan";
import { useSports } from "@/hooks/useSports";
import { toast } from "@/hooks/use-toast";
import type { Json } from "@/integrations/supabase/types";
import { formatDate, toDay } from "@/lib/dates";
import type { EditorState } from "@/lib/editorState";
import { DEFAULTS, recentKey } from "@/lib/exerciseSearch";
import { headerError, headerOf, headerPayload, type PlanHeader } from "@/lib/planForm";
import type { PlanStatus } from "@/lib/plans";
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
  // Dopo aver mostrato il passo giusto, il cursore va sul campo da correggere.
  useEffect(() => {
    if (!goingTo) return;
    const field = goingTo.level === "error" ? panel.current?.querySelector<HTMLElement>('[aria-invalid="true"]') : null;
    (field ?? panel.current)?.focus();
    setGoingTo(null);
  }, [goingTo]);

  const mutation = useSavePlan({
    table: "workout_plans",
    save,
    draft,
    queryKeys: [queryKey, recentKey(userId)],
    activated: own ? "Scheda attivata" : "Scheda attivata: ora l'atleta la vede",
    onClose,
  });
  const submit = (activate: boolean) => {
    const message = problem ?? errors[0]?.message;
    if (message) {
      if (problem) go(SETTINGS);
      else goTo(errors[0]);
      toast({ title: "Controlla i dati", description: message, variant: "destructive" });
      return;
    }
    mutation.mutate({ values: { ...headerPayload(header), sport, blocks: buildBlocks(blocks).blocks! }, activate });
  };

  const built = step === REVIEW && !errors.length ? (buildBlocks(blocks).blocks as unknown as BlockData[]) : null;

  return (
    <EditorShell
      title={title}
      description={description}
      steps={STEPS}
      step={step}
      onStep={go}
      isWrong={isWrong}
      page={day?.key}
      panel={panel}
      draft={draft}
      isDraft={status === "draft"}
      pending={mutation.isPending}
      onSubmit={submit}
      onClose={onClose}
      aside={
        <PlanSummary
          blocks={blocks}
          issues={issues}
          onIssue={goTo}
          onOpen={(key) => {
            setDayKey(key);
            go(EXERCISES);
          }}
        />
      }
    >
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
    </EditorShell>
  );
}
