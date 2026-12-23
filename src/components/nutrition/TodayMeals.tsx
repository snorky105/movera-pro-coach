import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { usePlanDays } from "@/hooks/usePlanDays";
import { useToday } from "@/hooks/useToday";
import { nutrientText } from "@/lib/macros";
import { dayTotals, isEmptyMeal, type PlanDay } from "@/lib/nutrition";
import { daysOf, fetchNutritionPlans, plansKey } from "@/lib/plans";

const NO_DAYS: PlanDay[] = [];

/** I pasti di oggi in breve. Senza un piano attivo non occupa spazio. */
export function TodayMeals({ athleteId }: { athleteId: string }) {
  const today = useToday();
  const { data } = useQuery({ queryKey: plansKey("nutrition_plans", athleteId), queryFn: () => fetchNutritionPlans(athleteId) });
  const plan = data?.find((p) => p.status === "active");
  const days = useMemo(() => (plan ? daysOf(plan) : NO_DAYS), [plan]);
  const dates = useMemo(() => [today], [today]);
  const { resolved, isPending } = usePlanDays(athleteId, days, dates);
  const day = resolved[0]?.match?.day;
  if (!day || isPending) return null;
  const meals = day.meals.filter((m) => !isEmptyMeal(m));

  return (
    <Card role="region" aria-label="Cosa mangi oggi" className="p-4 sm:p-6">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-bold">Cosa mangi oggi</h2>
        <Button variant="link" size="sm" className="h-auto p-0" asChild><Link to="/app/atleta/nutrizione">Apri il piano</Link></Button>
      </div>
      <p className="text-sm text-muted-foreground tabular-nums">
        {[day.name.trim(), nutrientText(dayTotals(day).values)].filter(Boolean).join(": ")}
      </p>
      <ul className="mt-3 divide-y divide-border/60 border-t border-border/60">
        {meals.map((m) => (
          <li key={m.id} className="flex gap-3 py-2.5 text-sm">
            <span className="w-12 shrink-0 tabular-nums text-muted-foreground">{m.time_of_day?.slice(0, 5)}</span>
            <span className="min-w-0">
              <span className="block font-semibold">{m.name}</span>
              <span className="block break-words text-muted-foreground">
                {m.is_flexible ? "Pasto libero" : m.items.map((i) => i.name).join(", ") || m.description}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
