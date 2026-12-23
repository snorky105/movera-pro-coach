import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown } from "lucide-react";
import { ExerciseVideo } from "@/components/ExerciseVideo";
import { BlockPicker } from "@/components/plans/BlockPicker";
import { prescription, Techniques } from "@/components/plans/WorkoutPlanView";
import { SetLogger } from "@/components/SetLogger";
import { Skeleton } from "@/components/ui/skeleton";
import { useToday } from "@/hooks/useToday";
import { CALENDAR_KEY, fetchPlanned } from "@/lib/agenda";
import { groupExercises } from "@/lib/exerciseGroups";
import type { WorkoutExercise, WorkoutPlan } from "@/lib/plans";
import { progressOf, suggestBlock } from "@/lib/session";
import type { SetLog } from "@/lib/setLogs";
import { formatMinutes, sessionMinutes } from "@/lib/training";
import { cn } from "@/lib/utils";

type Props = {
  athleteId: string;
  plan: WorkoutPlan;
  logs: SetLog[];
  onRest: (exercise: string, seconds: number) => void;
};

/** La scheda attiva come la usa l'atleta in palestra: il giorno di oggi già aperto, un esercizio alla volta. */
export function WorkoutSession(props: Props) {
  const today = useToday();
  const { athleteId, plan, logs } = props;
  const [picked, setPicked] = useState<string | null>(null);
  // Se il calendario non risponde si parte comunque dal giorno successivo all'ultimo svolto.
  const { data: planned = [], isPending } = useQuery({
    queryKey: [...CALENDAR_KEY, "session", athleteId, today],
    queryFn: () => fetchPlanned([athleteId], today, today),
    retry: 1,
  });
  // Scelto una volta sola: registrando le serie il giorno aperto non deve cambiare.
  const first = useRef<ReturnType<typeof suggestBlock<WorkoutPlan["blocks"][number]>> | null>(null);
  if (isPending) return <Skeleton className="h-60" />;
  if (!plan.blocks.length) return <p className="text-sm text-muted-foreground">Scheda senza blocchi.</p>;
  first.current ??= suggestBlock(plan, planned, logs, today);
  const { block: suggested, planned: due } = first.current;
  const block = plan.blocks.find((b) => b.id === (picked ?? suggested?.id)) ?? plan.blocks[0];

  return (
    <div className="space-y-5">
      {plan.blocks.length > 1 && (
        <BlockPicker blocks={plan.blocks} value={block.id} onChange={setPicked} today={due ? suggested?.id : undefined} />
      )}
      {/* I giorni restano montati: cambiando giorno non si perde ciò che si sta scrivendo. */}
      {plan.blocks.map((b) => (
        <div key={`${b.id}-${today}`} className={b.id === block.id ? undefined : "hidden"}>
          <Day {...props} block={b} today={today} />
        </div>
      ))}
    </div>
  );
}

function Day({ athleteId, block, logs, today, onRest }: Props & { block: WorkoutPlan["blocks"][number]; today: string }) {
  const groups = groupExercises(block.exercises) as WorkoutExercise[][];
  const progress = groups.map((g) => progressOf(g, logs, today));
  const [open, setOpen] = useState<string | null>(() => groups[Math.max(0, progress.findIndex((p) => !p.done))]?.[0].id ?? null);
  const items = useRef(new Map<string, HTMLLIElement>());
  const minutes = sessionMinutes(block.exercises);
  const finished = progress.filter((p) => p.done).length;

  /** Finito un esercizio si apre il prossimo ancora da fare. */
  const advance = (index: number) => {
    const order = [...groups.keys()].map((i) => (index + 1 + i) % groups.length);
    const next = order.find((i) => i !== index && !progress[i].done);
    const id = next === undefined ? null : groups[next][0].id;
    setOpen(id);
    if (id) requestAnimationFrame(() => items.current.get(id)?.scrollIntoView?.({ block: "nearest" }));
  };

  return (
    <section aria-label={block.title}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h4 className="font-display text-lg font-bold">{block.title}</h4>
        {minutes !== null && <span className="text-sm text-muted-foreground">circa {formatMinutes(minutes)}</span>}
      </div>
      {block.notes && <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{block.notes}</p>}
      {groups.length > 0 && (
        <div className="mt-3">
          <p role="status" className="text-sm">
            {finished === groups.length ? "Allenamento completo. Ottimo lavoro!" : `${finished} di ${groups.length} esercizi registrati oggi`}
          </p>
          <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full origin-left rounded-full bg-primary transition-transform duration-500 ease-out motion-reduce:transition-none"
              style={{ transform: `scaleX(${finished / groups.length})` }}
            />
          </div>
        </div>
      )}
      <ul className="mt-4 divide-y divide-border/60 border-y border-border/60">
        {groups.map((group, i) => {
          const [e] = group;
          const { did, total, done } = progress[i];
          const on = open === e.id;
          const split = group.length > 1;
          return (
            <li
              key={e.id}
              ref={(el) => {
                if (el) items.current.set(e.id, el);
                else items.current.delete(e.id);
              }}
              className="scroll-mt-20"
            >
              <button
                type="button"
                aria-expanded={on}
                aria-controls={`esercizio-${e.id}`}
                onClick={() => setOpen(on ? null : e.id)}
                className="flex w-full touch-manipulation items-center gap-3 rounded-md py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  aria-hidden
                  className={cn(
                    "grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums transition-colors duration-200",
                    done ? "bg-primary text-primary-foreground" : on ? "bg-lane-yellow" : "bg-secondary",
                  )}
                >
                  {done ? <Check className="h-4 w-4" /> : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-semibold">{e.exercise_name}</span>
                  <span className="block text-sm tabular-nums text-muted-foreground">
                    {split ? `${total} ${e.kind === "load" ? "serie" : "ripetute"} in tutto` : prescription(e)}
                  </span>
                </span>
                {did > 0 && (
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    <span className="sr-only">Registrate: </span>{did}/{total}
                  </span>
                )}
                <ChevronDown aria-hidden className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-out motion-reduce:transition-none", on && "rotate-180")} />
              </button>
              {/* Chiuso ma non smontato: i valori non ancora salvati restano. */}
              <div
                id={`esercizio-${e.id}`}
                className={cn(
                  "grid transition-[grid-template-rows,visibility] duration-200 ease-out motion-reduce:transition-none",
                  on ? "visible grid-rows-[1fr]" : "invisible grid-rows-[0fr]",
                )}
              >
                <div className="-mx-1 min-h-0 overflow-hidden px-1">
                  <div className="space-y-5 pb-5 sm:pl-11">
                    {group.map((x, n) => {
                      const text = (
                        <>
                          {split && <p className="text-sm font-medium tabular-nums">{prescription(x) || "Serie libere"}</p>}
                          {!!x.techniques?.length && <div className="flex flex-wrap gap-1.5"><Techniques exercise={x} /></div>}
                          {x.technique_note && <p className="text-sm">{x.technique_note}</p>}
                          {x.notes && <p className="text-sm text-muted-foreground">{x.notes}</p>}
                          <ExerciseVideo name={x.exercise_name} video_url={x.video_url} video_path={x.video_path} />
                        </>
                      );
                      return (
                        <div key={x.id} className={cn("space-y-2", split && "border-l-2 border-border pl-3")}>
                          {text}
                          <SetLogger
                            athleteId={athleteId}
                            exercise={x}
                            position={n}
                            group={group}
                            logs={logs}
                            today={today}
                            onRest={(seconds) => onRest(x.exercise_name, seconds)}
                            onComplete={() => {
                              const others = group.filter((o) => o.id !== x.id);
                              if (progressOf(others, logs, today).done) advance(i);
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
        {groups.length === 0 && <li className="py-3 text-sm text-muted-foreground">Nessun esercizio.</li>}
      </ul>
    </section>
  );
}
