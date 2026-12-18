import { useEffect, useRef, useState } from "react";
import { AlertCircle, Copy, Plus, Trash2 } from "lucide-react";
import { DaySettings } from "@/components/nutrition/DaySettings";
import { MealEditor } from "@/components/nutrition/MealEditor";
import { PlanDayView } from "@/components/nutrition/PlanDayView";
import { TargetBar } from "@/components/nutrition/TargetBar";
import { WeekGrid } from "@/components/nutrition/WeekGrid";
import { EditorShell } from "@/components/plans/EditorShell";
import { IconButton } from "@/components/plans/ExerciseEditor";
import { PlanFields } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { useDraft } from "@/hooks/useDraft";
import { useReorder } from "@/hooks/useReorder";
import { useSavePlan } from "@/hooks/useSavePlan";
import { toast } from "@/hooks/use-toast";
import { formatDate, toDay } from "@/lib/dates";
import type { MealPlanState } from "@/lib/editorState";
import { nutrientText } from "@/lib/macros";
import {
  copyDay, copyMeal, dayTotals, firstIssue, isEmptyMeal, newDay, newMeal, startingMeals, STRUCTURES, type PlanDay, type PlanMeal,
} from "@/lib/nutrition";
import { headerError, headerOf, headerPayload, type PlanHeader } from "@/lib/planForm";
import type { PlanStatus } from "@/lib/plans";
import { moveItem } from "@/lib/workoutForm";

const STEPS = ["Impostazioni", "Pasti", "Riepilogo"];
const [SETTINGS, MEALS, REVIEW] = [0, 1, 2];

export type MealPlanValues = ReturnType<typeof headerPayload> & { days: PlanDay[] };
export type MealPlanBuilderProps = {
  title: string;
  description: string;
  queryKey: unknown[];
  initial?: Parameters<typeof headerOf>[0] & { days: PlanDay[] };
  /** Assenti per i modelli, che non hanno date, calendario né allenamenti collegati. */
  athleteId?: string;
  status?: PlanStatus;
  /** Restituisce l'id del piano salvato. */
  save: (values: MealPlanValues) => Promise<string | null>;
  storageKey: string;
  base: string;
  restored?: MealPlanState;
  onClose: () => void;
};

/** Editor di piani alimentari e modelli: giornate tipo, pasti, alimenti e sostituti, con i totali sempre in vista. */
export function MealPlanBuilder({
  title, description, queryKey, initial, athleteId, status, save, storageKey, base, restored, onClose,
}: MealPlanBuilderProps) {
  const draft = useDraft<MealPlanState>(() => ({
    header: initial ? headerOf(initial) : { ...headerOf(), title: `${athleteId ? "Piano" : "Modello"} del ${formatDate(toDay(new Date()))}` },
    days: initial?.days.length ? initial.days : STRUCTURES[0].days(),
  }), { storageKey, base, restored });
  const { header, days } = draft.state;
  const [step, setStep] = useState(initial || restored ? MEALS : SETTINGS);
  const [dayId, setDayId] = useState(days[0].id);
  const day = days.find((d) => d.id === dayId) ?? days[0];
  const panel = useRef<HTMLElement>(null);
  const [correcting, setCorrecting] = useState(false);

  const setDays = (change: (days: PlanDay[]) => PlanDay[], tag?: string) => draft.update((s) => ({ ...s, days: change(s.days) }), tag);
  const inDay = (id: string, change: (d: PlanDay) => PlanDay, tag?: string) => setDays((p) => p.map((d) => (d.id === id ? change(d) : d)), tag);
  const setMeals = (change: (m: PlanMeal[]) => PlanMeal[], tag?: string) => inDay(day.id, (d) => ({ ...d, meals: change(d.meals) }), tag);
  const reorder = useReorder<HTMLOListElement>((from, to) => setMeals((p) => moveItem(p, from, to)));
  const addDay = (added: PlanDay) => {
    setDays((p) => [...p, added]);
    setDayId(added.id);
  };

  const problem = headerError(header);
  const issue = firstIssue(days);
  const untouched = days.every((d) => d.meals.every(isEmptyMeal));

  const go = (n: number) => {
    setStep(n);
    panel.current?.focus();
  };
  const correct = () => {
    setStep(problem ? SETTINGS : MEALS);
    if (!problem && issue?.day) setDayId(issue.day);
    setCorrecting(true);
  };
  // Dopo aver mostrato il passo giusto, il cursore va sul campo da correggere.
  useEffect(() => {
    if (!correcting) return;
    (panel.current?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? panel.current)?.focus();
    setCorrecting(false);
  }, [correcting]);

  const mutation = useSavePlan<MealPlanValues>({
    table: "nutrition_plans",
    save,
    draft,
    queryKeys: [queryKey],
    activated: "Piano attivato: ora l'atleta lo vede",
    onClose,
  });
  const submit = (activate: boolean) => {
    const message = problem ?? issue?.message;
    if (message) {
      correct();
      toast({ title: "Controlla i dati", description: message, variant: "destructive" });
      return;
    }
    mutation.mutate({ values: { ...headerPayload(header), days }, activate });
  };

  return (
    <EditorShell
      title={title}
      description={description}
      steps={STEPS}
      step={step}
      onStep={go}
      isWrong={(n) => (n === SETTINGS ? !!problem : n === MEALS && !!issue)}
      page={day.id}
      panel={panel}
      draft={draft}
      isDraft={status === "draft"}
      pending={mutation.isPending}
      onSubmit={submit}
      onClose={onClose}
      aside={
        <aside aria-label="Riepilogo del piano" className="order-first border-b border-border/60 pb-3 lg:order-none lg:border-b-0 lg:border-l lg:pb-0 lg:pl-6">
          <div className="lg:sticky lg:top-0">
            <details className="lg:hidden">
              <summary className="cursor-pointer text-sm font-medium tabular-nums">{day.name.trim() || "Giornata"}: {nutrientText(dayTotals(day).values) || "ancora vuota"}</summary>
              <div className="pt-3"><TargetBar day={day} totals={dayTotals(day)} /></div>
            </details>
            <div className="hidden lg:block">
              <h3 className="mb-3 font-medium">{day.name.trim() || "Giornata senza nome"}</h3>
              <TargetBar day={day} totals={dayTotals(day)} />
            </div>
          </div>
        </aside>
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
          {untouched && (
            <div role="group" aria-label="Com'è organizzato il piano">
              <p className="mb-2 text-sm font-medium">Com'è organizzato il piano?</p>
              <div className="grid gap-2 sm:grid-cols-3">
                {STRUCTURES.map((x) => (
                  <Button
                    key={x.label}
                    type="button"
                    variant="outline"
                    className="h-auto flex-col items-start gap-0.5 whitespace-normal py-3 text-left"
                    onClick={() => {
                      const next = x.days();
                      setDays(() => next);
                      setDayId(next[0].id);
                      go(MEALS);
                    }}
                  >
                    {x.label}
                    <span className="text-xs font-normal text-muted-foreground">{x.hint}</span>
                  </Button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
      {step === MEALS && (
        <>
          <nav aria-label="Giornate" className="flex gap-1.5 overflow-x-auto px-0.5 pb-3 pt-0.5">
            {days.map((d) => (
              <Button
                key={d.id}
                type="button"
                size="sm"
                variant={d.id === day.id ? "default" : "outline"}
                aria-current={d.id === day.id ? "true" : undefined}
                onClick={() => setDayId(d.id)}
              >
                {d.name.trim() || "Senza nome"}
                {issue?.day === d.id && <AlertCircle className="ml-1.5 h-4 w-4" aria-label="da correggere" />}
              </Button>
            ))}
            <IconButton label="Aggiungi giornata" className="h-9 w-9 shrink-0" onClick={() => addDay({ ...newDay(`Giornata ${days.length + 1}`), meals: startingMeals() })}>
              <Plus className="h-4 w-4" />
            </IconButton>
          </nav>
          <div key={day.id} className="space-y-6">
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" className="gap-1.5" onClick={() => addDay(copyDay(day, `${day.name.trim()} copia`.trim().slice(0, 80)))}>
                <Copy className="h-4 w-4" /> Duplica giornata
              </Button>
              <Button type="button" size="sm" variant="ghost" className="gap-1.5" disabled={days.length === 1} onClick={() => setDays((p) => p.filter((d) => d.id !== day.id))}>
                <Trash2 className="h-4 w-4" /> Elimina giornata
              </Button>
            </div>
            <DaySettings
              day={day}
              athleteId={athleteId}
              onChange={(patch) => inDay(day.id, (d) => ({ ...d, ...patch }), `${day.id}-${Object.keys(patch)}`)}
              onWeekday={(w) =>
                setDays((p) =>
                  p.map((d) => {
                    const others = d.weekdays.filter((x) => x !== w);
                    return { ...d, weekdays: d.id === day.id && others.length === d.weekdays.length ? [...others, w].sort() : others };
                  }),
                )
              }
            />
            <ol ref={reorder.listRef} aria-label={`Pasti di ${day.name.trim() || "questa giornata"}`} className="divide-y divide-border border-y border-border empty:hidden">
              {day.meals.map((m, i) => (
                <li key={m.id} className={`py-5 ${reorder.rowClass(i)}`}>
                  <MealEditor
                    meal={m}
                    reorder={{ index: i, with: reorder }}
                    onChange={(change, tag) => setMeals((p) => p.map((x) => (x.id === m.id ? change(x) : x)), tag)}
                    onDuplicate={() => setMeals((p) => p.flatMap((x) => (x.id === m.id ? [x, copyMeal(x)] : [x])))}
                    onRemove={() => setMeals((p) => p.filter((x) => x.id !== m.id))}
                    copyTo={days
                      .filter((d) => d.id !== day.id)
                      .map((d) => ({
                        id: d.id,
                        name: d.name,
                        copy: () => {
                          // Prende il posto del pasto vuoto dello stesso tipo, se c'è.
                          inDay(d.id, (to) => {
                            const at = to.meals.findIndex((x) => x.meal_type === m.meal_type && isEmptyMeal(x));
                            const copy = copyMeal(m);
                            return { ...to, meals: at < 0 ? [...to.meals, copy] : to.meals.map((x, n) => (n === at ? copy : x)) };
                          });
                          toast({ title: "Pasto copiato", description: `${m.name.trim() || "Pasto"} in ${d.name}` });
                        },
                      }))}
                  />
                </li>
              ))}
            </ol>
            <Button type="button" variant="outline" className="gap-1.5" onClick={() => setMeals((p) => [...p, newMeal("Pasto", "other")])}>
              <Plus className="h-4 w-4" /> Aggiungi pasto
            </Button>
          </div>
        </>
      )}
      {step === REVIEW && (
        <>
          <h3 className="font-display text-xl font-bold">{header.title.trim() || "Senza titolo"}</h3>
          {(problem ?? issue) ? (
            <Button type="button" variant="link" className="h-auto whitespace-normal p-0 text-left text-destructive" onClick={correct}>
              {problem ?? issue?.message}
            </Button>
          ) : (
            <>
              {athleteId && <WeekGrid athleteId={athleteId} days={days} />}
              {days.map((d) => <PlanDayView key={d.id} day={d} />)}
              {days.some((d) => d.meals.some(isEmptyMeal)) && <p className="text-sm text-muted-foreground">I pasti rimasti vuoti non vengono salvati.</p>}
            </>
          )}
        </>
      )}
    </EditorShell>
  );
}
