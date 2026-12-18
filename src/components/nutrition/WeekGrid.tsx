import { useMemo } from "react";
import { usePlanDays } from "@/hooks/usePlanDays";
import { useToday } from "@/hooks/useToday";
import { formatDate } from "@/lib/dates";
import { weekOf } from "@/lib/dayType";
import { nutrientText } from "@/lib/macros";
import { dayTotals, isEmptyMeal, weekAverage, type PlanDay } from "@/lib/nutrition";

/** Questa settimana: quale giornata vale in ogni data, con il calendario degli allenamenti. */
export function WeekGrid({ athleteId, days }: { athleteId: string; days: PlanDay[] }) {
  const today = useToday();
  const dates = useMemo(() => weekOf(today), [today]);
  const { resolved, isPending, error } = usePlanDays(athleteId, days, dates);
  // Una giornata ancora da scrivere non è una giornata da zero calorie.
  const written = resolved.map((r) => r.match?.day ?? null).filter((d) => d && !d.meals.every(isEmptyMeal));
  if (isPending) return <p className="text-sm text-muted-foreground">Caricamento del calendario...</p>;
  return (
    <section aria-label="Questa settimana">
      <h4 className="mb-1 font-display font-bold">Questa settimana</h4>
      {error && <p className="text-sm text-destructive">Allenamenti non caricati: i giorni ON possono non comparire.</p>}
      <ul className="divide-y divide-border/60 border-y border-border/60 text-sm">
        {resolved.map(({ date, trains, match }) => (
          <li key={date} className="flex flex-wrap justify-between gap-x-4 py-2">
            <span>
              <span className="inline-block w-24 first-letter:uppercase">{formatDate(date, "EEE d MMM")}</span>
              <span className="font-medium">{match?.day.name.trim() || "Giornata senza nome"}</span>
              {trains && <span className="text-muted-foreground">, allenamento</span>}
            </span>
            <span className="text-muted-foreground tabular-nums">{match && nutrientText(dayTotals(match.day).values)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm tabular-nums">Media al giorno: {nutrientText(weekAverage(written).values) || "n/d"}</p>
    </section>
  );
}
