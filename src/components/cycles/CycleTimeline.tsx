import { PHASES, weeksOf, type Macrocycle } from "@/lib/cycles";
import { formatDate } from "@/lib/dates";
import { formatNumber } from "@/lib/numbers";
import { cn } from "@/lib/utils";

/** Una colonna per settimana, alta quanto il volume, raggruppate per mesociclo. */
export function CycleTimeline({ cycle, monday }: { cycle: Macrocycle; /** Lunedì di questa settimana. */ monday: string }) {
  const weeks = weeksOf(cycle);
  const top = Math.max(100, ...weeks.map((w) => w.volume));
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ol aria-label="Mesocicli" className="flex min-w-full gap-3" style={{ width: weeks.length > 10 ? `${weeks.length * 2.25}rem` : undefined }}>
        {cycle.mesocycles.map((m) => (
          <li key={m.id} className="min-w-0" style={{ flexGrow: m.weeks.length, flexBasis: 0 }}>
            <ol className="flex h-28 items-end gap-1 border-b border-border">
              {weeks.filter((w) => w.meso === m).map((w) => {
                const now = w.monday === monday;
                return (
                  <li key={w.number} className="flex h-full min-w-0 flex-1 flex-col justify-end" aria-current={now ? "date" : undefined}>
                    <span className="sr-only">
                      Settimana {w.number}, dal {formatDate(w.monday, "d MMMM")}: serie al {formatNumber(w.volume)}%{w.rpe !== null && `, RPE ${formatNumber(w.rpe)}`}
                    </span>
                    <span aria-hidden className={cn("mb-1 text-center text-[11px] tabular-nums", now ? "font-bold" : "text-muted-foreground")}>{formatNumber(w.volume, 0)}</span>
                    <span
                      aria-hidden
                      className={cn("rounded-t-sm", PHASES[m.phase].bar, now ? "ring-2 ring-foreground ring-offset-1 ring-offset-card" : w.monday < monday && "opacity-50")}
                      style={{ height: `${(w.volume / top) * 75}%` }}
                    />
                  </li>
                );
              })}
            </ol>
            <p className="mt-1.5 truncate text-xs font-medium" title={m.title}>{m.title}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
