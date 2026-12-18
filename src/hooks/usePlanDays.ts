import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useToday } from "@/hooks/useToday";
import { CALENDAR_KEY, fetchPlanned } from "@/lib/agenda";
import { resolveDay, trainingDays } from "@/lib/dayType";
import type { PlanDay } from "@/lib/nutrition";

/** Quale giornata del piano vale in ogni data, secondo gli allenamenti in calendario dell'atleta. */
export function usePlanDays(athleteId: string, days: PlanDay[], dates: string[]) {
  const today = useToday();
  const [from, to] = [dates[0], dates[dates.length - 1]];
  const { data, isPending, error } = useQuery({
    queryKey: [...CALENDAR_KEY, "plan-days", athleteId, from, to],
    queryFn: () => fetchPlanned([athleteId], from, to),
    enabled: days.length > 0,
  });
  const resolved = useMemo(() => {
    const training = trainingDays(data ?? [], today);
    return dates.map((date) => ({ date, trains: training.has(date), match: resolveDay(days, date, { training }) }));
  }, [data, today, days, dates]);
  return { resolved, isPending: days.length > 0 && isPending, error };
}
