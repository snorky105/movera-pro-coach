import { DAY_LABELS, MEAL_LABELS, type NutritionPlan } from "@/lib/plans";
import { formatNumber } from "@/lib/numbers";

type Macros = {
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
};

const macroText = (m: Macros) =>
  [
    m.kcal !== null && `${formatNumber(m.kcal)} kcal`,
    m.protein_g !== null && `P ${formatNumber(m.protein_g)} g`,
    m.carbs_g !== null && `C ${formatNumber(m.carbs_g)} g`,
    m.fat_g !== null && `G ${formatNumber(m.fat_g)} g`,
  ]
    .filter(Boolean)
    .join(", ");

/** Macro target e pasti, sempre in sola lettura. */
export function NutritionPlanView({ plan }: { plan: NutritionPlan }) {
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
            <dd className="font-display text-2xl font-semibold">
              {value === null ? "n/d" : `${formatNumber(value)} ${unit}`}
            </dd>
          </div>
        ))}
      </dl>
      {days.length === 0 && <p className="text-sm text-muted-foreground">Nessun pasto inserito.</p>}
      {days.map(({ day, meals }) => (
        <section key={day ?? "all"}>
          <h4 className="font-display font-semibold mb-1">{day === null ? "Ogni giorno" : DAY_LABELS[day - 1]}</h4>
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
