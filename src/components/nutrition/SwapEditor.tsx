import { Trash2 } from "lucide-react";
import { NumberField, SelectField } from "@/components/nutrition/fields";
import { FoodSearch } from "@/components/nutrition/FoodSearch";
import { IconButton } from "@/components/plans/ExerciseEditor";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useFoods } from "@/hooks/useFoods";
import { BASIS_LABELS, equivalent, KCAL_WARNING, mainNutrient, refreshSwaps, swapCandidates } from "@/lib/equivalence";
import { itemFromFood, type Food } from "@/lib/foods";
import type { MacroKey, PlanItem } from "@/lib/nutrition";
import { formatNumber } from "@/lib/numbers";

const SUGGESTED = 6;

const signed = (delta: number) => {
  const n = Math.round(delta * 100);
  return n === 0 ? "stesse calorie" : `${n > 0 ? "+" : ""}${n}% calorie`;
};

/** Scarto di calorie per la quantità scritta, che può essere stata corretta a mano. */
function kcalDelta(item: PlanItem, swap: PlanItem) {
  const before = (item.per_100.kcal ?? 0) * item.grams;
  return before && swap.grams && swap.per_100.kcal !== undefined ? (swap.per_100.kcal * swap.grams) / before - 1 : null;
}

/** Sostituti di un alimento, con le quantità equivalenti già calcolate. */
export function SwapEditor({ item, onChange }: { item: PlanItem; onChange: (next: PlanItem, tag?: string) => void }) {
  const { foods } = useFoods();
  const main = mainNutrient(item.per_100);
  const taken = new Set([item.name, ...item.swaps.map((s) => s.name)]);
  const suggested = item.grams > 0 ? swapCandidates(item, foods).filter((c) => !taken.has(c.food.name)).slice(0, SUGGESTED) : [];
  const add = (food: Food, grams: number) => onChange({ ...item, swaps: [...item.swaps, itemFromFood(food, grams)] });

  return (
    <div className="space-y-4 rounded-md bg-muted/50 p-3">
      <SelectField
        className="max-w-xs"
        label="A parità di"
        value={item.swap_basis ?? ""}
        onChange={(v) => onChange(refreshSwaps({ ...item, swap_basis: (v || null) as MacroKey | null }))}
        options={[["", `${BASIS_LABELS[main]} (automatico)`], ...(Object.entries(BASIS_LABELS) as [string, string][])]}
      />
      {item.swaps.length > 0 && (
        <ul aria-label={`Sostituti di ${item.name}`} className="space-y-2">
          {item.swaps.map((s) => {
            const delta = kcalDelta(item, s);
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-2">
                <span className="min-w-40 flex-1 text-sm">{s.name}</span>
                <NumberField
                  compact
                  unit="g"
                  className="w-24"
                  label={`Grammi di ${s.name}`}
                  value={s.grams}
                  invalid={!(s.grams >= 1)}
                  onChange={(grams) =>
                    onChange({ ...item, swaps: item.swaps.map((x) => (x.id === s.id ? { ...x, grams: grams ?? NaN } : x)) }, `grammi-${s.id}`)
                  }
                />
                <span className={`w-28 text-xs ${delta !== null && Math.abs(delta) > KCAL_WARNING ? "font-medium text-destructive" : "text-muted-foreground"}`}>
                  {delta !== null && signed(delta)}
                </span>
                <IconButton label={`Togli il sostituto ${s.name}`} className="h-9 w-9" onClick={() => onChange({ ...item, swaps: item.swaps.filter((x) => x.id !== s.id) })}>
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              </li>
            );
          })}
        </ul>
      )}
      {suggested.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-medium">Equivalenti suggeriti</p>
          <div className="flex flex-wrap gap-1.5">
            {suggested.map(({ food, match }) => (
              <Button
                key={food.id}
                type="button"
                size="sm"
                variant="outline"
                className="h-auto min-h-9 whitespace-normal py-1 text-left"
                title={match.kcalDelta === null ? undefined : signed(match.kcalDelta)}
                onClick={() => add(food, match.grams)}
              >
                {food.name}, {formatNumber(match.grams)} g
              </Button>
            ))}
          </div>
        </div>
      )}
      <FoodSearch
        label={`Cerca un sostituto di ${item.name}`}
        placeholder="Cerca un altro sostituto"
        onPick={(food, grams) => add(food, grams ?? equivalent(item, food.per_100)?.grams ?? 100)}
      />
      {item.swap_group && (
        <label className="flex items-start gap-2 text-sm">
          <Checkbox className="mt-0.5" checked={item.free_swap} onCheckedChange={(v) => onChange({ ...item, free_swap: v === true })} />
          L'atleta può scegliere anche altri alimenti del gruppo "{item.swap_group}", con la quantità equivalente
        </label>
      )}
    </div>
  );
}
