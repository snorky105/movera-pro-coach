import { useQuery } from "@tanstack/react-query";
import type { LinkedAthlete } from "@/hooks/useLinkedAthletes";
import { useToday } from "@/hooks/useToday";
import { buildAlerts, type Alert } from "@/lib/alerts";
import type { AssignmentType } from "@/lib/assignments";
import { addDays } from "@/lib/dates";
import { fetchRosterCheckIns, fetchRosterPlans } from "@/lib/roster";

/** Ultimi 14 giorni di check-in, piani e segnalazioni degli atleti: la home e l'elenco leggono gli stessi dati. */
export function useRosterStatus(athletes: LinkedAthlete[], type: AssignmentType) {
  const today = useToday();
  const isCoach = type === "coaching";
  const table = isCoach ? "workout_plans" : "nutrition_plans";
  const ids = athletes.map((a) => a.id);
  const { data, isPending, error } = useQuery({
    queryKey: ["dashboard", table, today, ids],
    queryFn: async () => {
      const [checkIns, plans] = await Promise.all([
        fetchRosterCheckIns(ids, addDays(today, -13), today),
        fetchRosterPlans(table, ids),
      ]);
      return { checkIns, plans };
    },
    enabled: ids.length > 0,
  });
  const { checkIns = [], plans = [] } = data ?? {};
  const alerts: Alert[] = data
    ? buildAlerts(athletes, checkIns, plans, today, isCoach ? "programma di allenamento" : "piano alimentare")
    : [];
  return { today, checkIns, plans, alerts, error, isPending: ids.length > 0 && isPending };
}
