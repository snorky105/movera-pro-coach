import { PlanDayView } from "@/components/nutrition/PlanDayView";
import { DAY_LABELS, MEAL_LABELS, type NutritionPlan } from "@/lib/plans";
import { macroText } from "@/lib/macros";
import { formatNumber } from "@/lib/numbers";

/** Obiettivi e pasti, sempre in sola lettura. */
export function NutritionPlanView({ plan }: { plan: NutritionPlan }) {
  if (plan.days.length) return <div className="space-y-6">{plan.days.map((d) => <PlanDayView key={d.id} day={d} />)}</div>;
  return <TextPlan plan={plan} />;
}

/** Piano scritto con la versione precedente: pasti a parole, senza giornate. */
function TextPlan({ plan }: { plan: NutritionPlan }) {
  const targets: [string, number | null, string][] = [
    ["Calorie", plan.kcal_target, "kcal"],
    ["Proteine", plan.protein_g, "g"],
    ["Carboidrati", plan.carbs_g, "g"],
    ["Grassi", plan.fat_g, "g"],
  ];
  const days = [null, 1, 2, 3, 4, 5, 6, 7]
    .map((day) => ({ day, meals: plan.meals.filter((m) => m.day_of_week === day) }))
    .filter((d) => d.meals.length > 0);

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {targets.map(([label, value, unit]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-display text-2xl font-bold">
              {value === null ? "n/d" : `${formatNumber(value)} ${unit}`}
            </dd>
          </div>
        ))}
      </dl>
      {days.length === 0 && <p className="text-sm text-muted-foreground">Nessun pasto inserito.</p>}
      {days.map(({ day, meals }) => (
        <section key={day ?? "all"}>
          <h4 className="font-display font-bold mb-1">{day === null ? "Ogni giorno" : DAY_LABELS[day - 1]}</h4>
          <ul className="divide-y divide-border/60 border-y border-border/60">
            {meals.map((m) => (
              <li key={m.id} className="py-3">
                <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                  <span className="text-sm font-medium">
                    {m.name} <span className="font-normal text-muted-foreground">({MEAL_LABELS[m.meal_type]})</span>
                  </span>
                  <span className="text-sm text-muted-foreground tabular-nums">{macroText(m)}</span>
                </div>
                {m.description && <p className="text-sm text-muted-foreground mt-1 whitespace-pre-line">{m.description}</p>}
                {m.notes && <p className="text-xs text-muted-foreground mt-1">{m.notes}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
