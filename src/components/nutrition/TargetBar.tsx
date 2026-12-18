import { energySplit, MICROS, progress, type MicroKey, type NutrientKey, type PlanDay, type Totals } from "@/lib/nutrition";
import { formatNumber } from "@/lib/numbers";

const ROWS: [NutrientKey, keyof Pick<PlanDay, "kcal_target" | "protein_g" | "carbs_g" | "fat_g" | "fiber_g">, string, string][] = [
  ["kcal", "kcal_target", "Calorie", "kcal"],
  ["protein_g", "protein_g", "Proteine", "g"],
  ["carbs_g", "carbs_g", "Carboidrati", "g"],
  ["fat_g", "fat_g", "Grassi", "g"],
  ["fiber_g", "fiber_g", "Fibre", "g"],
];

function Row({ label, unit, totals, nutrient, target, hideEmpty }: {
  label: string; unit: string; totals: Totals; nutrient: NutrientKey; target: number | null | undefined; hideEmpty?: boolean;
}) {
  const value = totals.values[nutrient];
  const p = progress(value, target);
  if (hideEmpty && value === undefined && !p) return null;
  const digits = unit === "kcal" || unit === "µg" || unit === "mg" ? 0 : 1;
  const show = (n: number) => `${formatNumber(n, digits)} ${unit}`;
  return (
    <div>
      <div className="flex justify-between gap-3 text-sm">
        <dt>{label}</dt>
        <dd className="text-right tabular-nums">
          {totals.partial.includes(nutrient) && value !== undefined && <span className="text-muted-foreground">almeno </span>}
          {value === undefined ? "n/d" : show(value)}
          {p && <span className="text-muted-foreground"> / {show(p.target)}</span>}
        </dd>
      </div>
      {p && (
        <dd>
          <div aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full rounded-full ${p.state === "over" ? "bg-destructive" : p.state === "ok" ? "bg-primary" : "bg-warning"}`}
              style={{ width: `${Math.min(100, p.ratio * 100)}%` }}
            />
          </div>
          <p className={`mt-0.5 text-xs ${p.state === "over" ? "text-destructive" : "text-muted-foreground"}`}>
            {p.state === "ok" ? "Obiettivo raggiunto" : p.left > 0 ? `Mancano ${show(p.left)}` : `Oltre di ${show(-p.left)}`}
          </p>
        </dd>
      )}
    </div>
  );
}

/** Totali della giornata accanto agli obiettivi, aggiornati mentre si scrive. */
export function TargetBar({ day, totals }: { day: PlanDay; totals: Totals }) {
  const split = energySplit(totals.values);
  const percent = (n: number) => `${Math.round(n * 100)}%`;
  return (
    <section aria-label={`Totali di ${day.name || "questa giornata"}`} className="space-y-3">
      <dl className="space-y-2.5">
        {ROWS.map(([nutrient, target, label, unit]) => (
          <Row key={nutrient} label={label} unit={unit} nutrient={nutrient} totals={totals} target={day[target]} />
        ))}
      </dl>
      {split && (
        <p className="text-xs text-muted-foreground">
          Energia: proteine {percent(split.protein_g)}, carboidrati {percent(split.carbs_g)}, grassi {percent(split.fat_g)}.
        </p>
      )}
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">Vitamine e minerali</summary>
        <dl className="mt-2 space-y-1.5">
          {(Object.keys(MICROS) as MicroKey[]).map((key) => (
            <Row key={key} hideEmpty label={MICROS[key][0]} unit={MICROS[key][1]} nutrient={key} totals={totals} target={day.micro_targets[key]} />
          ))}
        </dl>
        <p className="mt-2 text-xs text-muted-foreground">"Almeno": qualche alimento non riporta quel valore.</p>
      </details>
    </section>
  );
}
