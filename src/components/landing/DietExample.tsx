import { useState } from "react";
import { ON_DAY, OFF_DAY, dietTotals, foodName, weekShopping } from "@/components/landing/diet";
import type { SportExample } from "@/components/landing/sports";
import { formatNumber } from "@/lib/numbers";
import { DAY_LABELS } from "@/lib/plans";
import { formatGrams } from "@/lib/shoppingList";

const VIEWS = [["plan", "Cosa mangia"], ["shopping", "Spesa"]] as const;

/** Il piano dell'atleta sulla settimana dello sport scelto: ON nei giorni di allenamento, OFF negli altri. */
export function DietExample({ sport }: { sport: SportExample }) {
  const [picked, setPicked] = useState(0);
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("plan");
  const days = sport.days.map((s) => (s && s.kind !== "meeting" ? ON_DAY : OFF_DAY));
  const day = days[picked];
  const { kcal, protein, carbs, fat } = dietTotals(day);

  return (
    <div className="paper">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Vista del piano" className="flex gap-2">
          {VIEWS.map(([id, label]) => (
            <button key={id} type="button" className="sport" aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>
          ))}
        </div>
        <p className="text-muted-foreground">Dati d'esempio, {sport.name}</p>
      </div>

      {view === "plan" ? (
        <>
          <div role="group" aria-label="Giorno" className="mt-5 grid grid-cols-7 gap-1 sm:gap-2">
            {DAY_LABELS.map((label, i) => (
              <button
                key={label}
                type="button"
                className="diet-day"
                aria-pressed={i === picked}
                aria-label={`${label}, ${days[i].name}`}
                onClick={() => setPicked(i)}
              >
                <span>{label.slice(0, 3)}</span>
                <span className={days[i] === ON_DAY ? "on" : "off"}>{days[i] === ON_DAY ? "ON" : "OFF"}</span>
              </button>
            ))}
          </div>
          <div aria-live="polite" className="mt-6 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h3>{day.name}</h3>
            <p className="tabular-nums">
              <strong className="font-bold">{formatNumber(kcal, 0)} kcal</strong>, proteine {protein} g, carboidrati {carbs} g, grassi {fat} g
            </p>
          </div>
          <div className="mt-3">
            {day.meals.map((m) => (
              <section key={m.name} className="border-t-2 border-border py-3 sm:grid sm:grid-cols-[7.5rem_1fr]">
                <h4 className="font-semibold">{m.name}</h4>
                <ul>
                  {m.items.map((i) => (
                    <li key={i.food}>
                      {foodName(i.food)}, {i.grams} g
                      {i.swap && <span className="text-muted-foreground"> oppure {i.swap}</span>}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      ) : (
        <>
          <h3 className="mt-6">Spesa da lunedì a domenica</h3>
          <ul className="mt-3 gap-x-10 sm:columns-2">
            {weekShopping(days).map((i) => (
              <li key={i.name} className="flex justify-between gap-4 border-t-2 border-border py-2.5 break-inside-avoid">
                <span>{i.name}</span>
                <span className="font-semibold tabular-nums whitespace-nowrap">{formatGrams(i.grams)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-muted-foreground">Pesi a crudo, senza contare i sostituti.</p>
        </>
      )}
    </div>
  );
}
