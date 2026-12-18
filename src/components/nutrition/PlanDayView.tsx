import { macroText, nutrientText } from "@/lib/macros";
import { dayTotals, isEmptyMeal, mealTotals, whenText, type PlanDay, type PlanItem, type PlanMeal } from "@/lib/nutrition";
import { formatNumber } from "@/lib/numbers";
import { MEAL_LABELS } from "@/lib/plans";

const amount = (i: PlanItem) => `${i.name}, ${i.portion_label ? `${i.portion_label} (${formatNumber(i.grams)} g)` : `${formatNumber(i.grams)} g`}`;

/** Una giornata del piano, in sola lettura. */
export function PlanDayView({ day }: { day: PlanDay }) {
  const target = macroText({ ...day, kcal: day.kcal_target });
  return (
    <section aria-label={day.name}>
      <h4 className="font-display font-bold">
        {day.name.trim() || "Giornata senza nome"} <span className="font-sans text-sm font-normal text-muted-foreground">{whenText(day)}</span>
      </h4>
      <p className="text-sm text-muted-foreground tabular-nums">
        Totale: {nutrientText(dayTotals(day).values) || "n/d"}{target && `. Obiettivo: ${target}`}
      </p>
      <ul className="mt-2 divide-y divide-border/60 border-y border-border/60">
        {day.meals.filter((m) => !isEmptyMeal(m)).map((m) => (
          <li key={m.id} className="py-3">
            <MealView meal={m} />
            {m.alternatives.filter((a) => !isEmptyMeal(a)).map((a) => (
              <div key={a.id} className="mt-3 border-l-2 border-primary/40 pl-3">
                <p className="text-xs text-muted-foreground">In alternativa</p>
                <MealView meal={a} />
              </div>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}

function MealView({ meal }: { meal: PlanMeal }) {
  const type = MEAL_LABELS[meal.meal_type];
  const detail = [type !== meal.name && type, meal.time_of_day].filter(Boolean).join(", ");
  return (
    <>
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
        <span className="font-medium">
          {meal.name}{" "}
          {detail && <span className="font-normal text-muted-foreground">({detail})</span>}
        </span>
        <span className="text-muted-foreground tabular-nums">{nutrientText(mealTotals(meal).values)}</span>
      </div>
      {meal.is_flexible && <p className="mt-1 text-sm">Pasto libero: scegli tu gli alimenti, restando su questi valori.</p>}
      {!meal.is_flexible && meal.items.length > 0 && (
        <ul className="mt-1 space-y-0.5 text-sm">
          {meal.items.map((i) => (
            <li key={i.id}>
              {amount(i)}
              {i.swaps.length > 0 && <span className="text-muted-foreground"> oppure {i.swaps.map(amount).join(" oppure ")}</span>}
              {i.notes && <span className="block whitespace-pre-line text-xs text-muted-foreground">{i.notes}</span>}
            </li>
          ))}
        </ul>
      )}
      {meal.description && <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{meal.description}</p>}
      {meal.notes && <p className="mt-1 text-xs text-muted-foreground">{meal.notes}</p>}
    </>
  );
}
