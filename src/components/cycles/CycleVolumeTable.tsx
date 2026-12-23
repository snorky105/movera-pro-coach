import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { useVolumeRules } from "@/hooks/useVolumeRules";
import { atWeek, weeksOf, type Macrocycle } from "@/lib/cycles";
import { addDays, formatDate } from "@/lib/dates";
import { formatNumber } from "@/lib/numbers";
import type { WorkoutPlan } from "@/lib/plans";
import { doneVolume, fetchTrainingLogs, musclesIn, trainingKey, volumeOf } from "@/lib/training";
import { cn } from "@/lib/utils";
import { againstTarget, rulesText } from "@/lib/volumeRules";

/** Serie previste e fatte, muscolo per muscolo e settimana per settimana. */
export function CycleVolumeTable({ athleteId, cycle, plans, monday }: {
  athleteId: string;
  cycle: Macrocycle;
  plans: WorkoutPlan[];
  monday: string;
}) {
  const rules = useVolumeRules(athleteId);
  const weeks = weeksOf(cycle);
  const from = weeks[0].monday;
  const started = from <= monday;
  /** Sul telefono le settimane non ci stanno tutte: si parte da quella in corso, con la precedente accanto. */
  const showNow = useCallback((cell: HTMLTableCellElement | null) => {
    const box = cell?.closest("div");
    const names = cell?.parentElement?.firstElementChild;
    if (box && names) box.scrollLeft = cell.offsetLeft - names.clientWidth - cell.clientWidth;
  }, []);
  const logs = useQuery({
    queryKey: [...trainingKey(athleteId), from],
    queryFn: () => fetchTrainingLogs(athleteId, from),
    enabled: started,
  });
  if (started && logs.isPending) return <Skeleton className="h-60" />;

  const exercises = plans.flatMap((p) => p.blocks.flatMap((b) => b.exercises));
  const columns = weeks.map((w) => {
    const plan = plans.find((p) => p.id === w.meso.plan_id);
    const sunday = addDays(w.monday, 6);
    return {
      ...w,
      planned: volumeOf(plan ? atWeek(plan.blocks, w).flatMap((b) => b.exercises) : [], rules),
      done: w.monday <= monday && logs.data
        ? doneVolume(logs.data.filter((l) => l.log_date >= w.monday && l.log_date <= sunday), exercises, rules)
        : null,
    };
  });
  const muscles = musclesIn(...columns.flatMap((c) => (c.done ? [c.planned, c.done] : [c.planned])));
  const unknown = [...new Set(columns.flatMap((c) => c.planned.unknown))];
  if (!muscles.length)
    return <p className="text-sm text-muted-foreground">Collega una scheda ai mesocicli per vedere le serie per muscolo, settimana per settimana.</p>;
  const top = Math.max(...columns.flatMap((c) => muscles.map((m) => c.planned.sets[m] ?? 0)), 1);

  return (
    <div className="space-y-3">
      {logs.error && <p className="text-sm text-destructive">Serie fatte non disponibili: {logs.error.message}</p>}
      <div className="-mr-4 overflow-x-auto pr-4 sm:mr-0 sm:pr-0">
        <table className="w-full border-separate border-spacing-0.5 text-sm tabular-nums">
          <caption className="sr-only">Serie per muscolo in ogni settimana del macrociclo</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 bg-card pr-3 text-left text-xs font-medium text-muted-foreground">Settimana</th>
              {columns.map((c) => (
                <th key={c.number} ref={c.monday === monday ? showNow : undefined} scope="col" title={`Dal ${formatDate(c.monday)}`} className={cn("min-w-11 rounded-sm px-1 py-1 text-xs", c.monday === monday ? "bg-foreground font-bold text-background" : "font-medium text-muted-foreground")}>
                  {c.number}{c.monday === monday && <span className="sr-only">, in corso</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {muscles.map((m) => {
              const target = rules.targets[m];
              return (
                <tr key={m}>
                  <th scope="row" className="sticky left-0 z-10 bg-card py-1 pr-3 text-left font-normal">
                    {m}
                    {target && <span className="block text-xs text-muted-foreground">{formatNumber(target[0])}-{formatNumber(target[1])}</span>}
                  </th>
                  {columns.map((c) => {
                    const sets = c.planned.sets[m] ?? 0;
                    const state = c.planned.sets[m] === undefined ? null : againstTarget(sets, target);
                    return (
                      <td key={c.number} className="rounded-sm px-1 py-1 text-center" style={{ backgroundColor: `hsl(var(--primary) / ${sets ? 0.06 + (sets / top) * 0.24 : 0.03})` }}>
                        <span className="block font-semibold">
                          {sets ? formatNumber(sets) : "-"}
                          {(state === "sotto" || state === "sopra") && (
                            <>
                              <span aria-hidden> {state === "sotto" ? "↓" : "↑"}</span>
                              <span className="sr-only">, {state} l'obiettivo</span>
                            </>
                          )}
                        </span>
                        {c.done && <span className="block text-xs"><span className="sr-only">fatte </span>{formatNumber(c.done.sets[m] ?? 0)}</span>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        In grassetto le serie previste{started && ", sotto quelle fatte"}, se ogni giorno della scheda si fa una volta a settimana.
        {muscles.some((m) => rules.targets[m]) && " Le frecce dicono se una settimana è sotto o sopra l'obiettivo."} {rulesText(rules)}
      </p>
      {unknown.length > 0 && <p className="text-sm">Senza muscolo, quindi non contati: {unknown.join(", ")}.</p>}
    </div>
  );
}
