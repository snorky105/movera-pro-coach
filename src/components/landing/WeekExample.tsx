import { useState } from "react";
import { ON_DAY, OFF_DAY, dietTotals, foodName, weekShopping } from "@/components/landing/diet";
import { SPORTS, type SportExample } from "@/components/landing/sports";
import { useCountTo } from "@/hooks/useCountTo";
import { formatNumber } from "@/lib/numbers";
import { DAY_LABELS } from "@/lib/plans";
import { formatGrams } from "@/lib/shoppingList";

const LONGEST = 90; // minuti: la barra più lunga della settimana

/** La settimana di uno sport: a ogni giorno di allenamento corrisponde la giornata ON del piano, agli altri la OFF. */
export function WeekExample({ sport, onSport }: { sport: SportExample; onSport: (sport: SportExample) => void }) {
  const [picked, setPicked] = useState(0);
  const [shopping, setShopping] = useState(false);
  const diets = sport.days.map((s) => (s && s.kind !== "meeting" ? ON_DAY : OFF_DAY));
  const day = diets[picked];
  const session = sport.days[picked];
  const { kcal, protein, carbs, fat } = dietTotals(day);
  const shownKcal = useCountTo(kcal);

  return (
    <>
      <div role="group" aria-label="Sport della settimana d'esempio" className="picker">
        {SPORTS.map((s) => (
          <button key={s.id} type="button" aria-pressed={s.id === sport.id} onClick={() => onSport(s)}>{s.name}</button>
        ))}
      </div>
      <div className="week-grid">
        <ol data-reveal="" aria-label={`Settimana di ${sport.name}`}>
          {sport.days.map((s, i) => (
            <li key={DAY_LABELS[i]}>
              <button type="button" className="lane" aria-pressed={i === picked} onClick={() => setPicked(i)}>
                <span className="lane-day">
                  <span aria-hidden className="md:hidden">{DAY_LABELS[i].slice(0, 3)}</span>
                  <span className="sr-only md:not-sr-only">{DAY_LABELS[i]}</span>
                </span>
                {s ? (
                  <span key={sport.id} className={`session ${s.kind}`} style={{ width: `${(s.min / LONGEST) * 100}%`, "--i": i } as React.CSSProperties}>
                    <span>{s.label}</span>
                    <span className="session-min">{s.min} min</span>
                  </span>
                ) : (
                  <span>Riposo</span>
                )}
                <span className="lane-diet">{diets[i] === ON_DAY ? "ON" : "OFF"}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="day-panel">
          <div role="group" aria-label="Dieta o spesa" className="picker picker-light">
            <button type="button" aria-pressed={!shopping} onClick={() => setShopping(false)}>Dieta</button>
            <button type="button" aria-pressed={shopping} onClick={() => setShopping(true)}>Spesa</button>
          </div>
          {shopping ? (
            <>
              <h3>Spesa da lunedì a domenica</h3>
              <ul className="shopping">
                {weekShopping(diets).map((i) => (
                  <li key={i.name}><span>{i.name}</span><span>{formatGrams(i.grams)}</span></li>
                ))}
              </ul>
            </>
          ) : (
            <div aria-live="polite">
              <h3>{DAY_LABELS[picked]}, {day === ON_DAY ? "giornata ON" : "giornata OFF"}</h3>
              <p className="quiet">{session ? session.label : "Riposo"}</p>
              <p className="kcal"><span aria-hidden>{formatNumber(shownKcal, 0)} kcal</span><span className="sr-only">{formatNumber(kcal, 0)} kcal</span></p>
              <p className="quiet">Proteine {protein} g, carboidrati {carbs} g, grassi {fat} g</p>
              <dl>
                {day.meals.map((m) => (
                  <div key={m.name}>
                    <dt>{m.name}</dt>
                    <dd>{m.items.map((i) => `${foodName(i.food)} ${i.grams} g`).join(", ")}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
