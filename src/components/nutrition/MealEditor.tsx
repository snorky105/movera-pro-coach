import { useState } from "react";
import { ArrowLeftRight, Copy, GripVertical, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { NumberField, SelectField } from "@/components/nutrition/fields";
import { FoodSearch } from "@/components/nutrition/FoodSearch";
import { SwapEditor } from "@/components/nutrition/SwapEditor";
import { IconButton } from "@/components/plans/ExerciseEditor";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { useFoods } from "@/hooks/useFoods";
import { useRecipes } from "@/hooks/useRecipes";
import { useReorder, type Reorder } from "@/hooks/useReorder";
import { refreshSwaps } from "@/lib/equivalence";
import { itemFromFood } from "@/lib/foods";
import { nutrientText } from "@/lib/macros";
import { copyItem, copyMeal, itemNutrients, mealTotals, newMeal, type PlanItem, type PlanMeal } from "@/lib/nutrition";
import { MEAL_LABELS, type MealType } from "@/lib/plans";
import { itemFromRecipe, recipePortions } from "@/lib/recipes";
import { moveItem } from "@/lib/workoutForm";

type Change<T> = (value: T) => T;
const OWN = [["kcal", "Calorie", "kcal"], ["protein_g", "Proteine", "g"], ["carbs_g", "Carboidrati", "g"], ["fat_g", "Grassi", "g"], ["fiber_g", "Fibre", "g"]] as const;

type Props = {
  meal: PlanMeal;
  onChange: (change: Change<PlanMeal>, tag?: string) => void;
  onRemove: () => void;
  /** Assenti per le alternative, che stanno dentro un altro pasto. */
  reorder?: { index: number; with: Reorder };
  onDuplicate?: () => void;
  /** Altre giornate in cui copiare il pasto. */
  copyTo?: { id: string; name: string; copy: () => void }[];
};

/** Un pasto: alimenti con grammi e sostituti, oppure solo un obiettivo. */
export function MealEditor({ meal, onChange, onRemove, reorder, onDuplicate, copyTo = [] }: Props) {
  const items = useReorder<HTMLUListElement>((from, to) => onChange((m) => ({ ...m, items: moveItem(m.items, from, to) })));
  const nested = !reorder;
  const name = meal.name.trim() || "pasto senza nome";
  const set = (patch: Partial<PlanMeal>) => onChange((m) => ({ ...m, ...patch }), `${meal.id}-${Object.keys(patch)}`);
  const setItem = (id: string, next: PlanItem, tag?: string) =>
    onChange((m) => ({ ...m, items: m.items.map((i) => (i.id === id ? next : i)) }), tag);
  const { values } = mealTotals(meal);
  const byHand = meal.is_flexible || (!meal.items.length && (!!meal.description?.trim() || meal.kcal !== null));

  return (
    <section aria-label={nested ? `Alternativa: ${name}` : name} className="space-y-3">
      <div className="flex items-end gap-2">
        {reorder && (
          <IconButton
            label={`Riordina ${name}: trascina, o usa le frecce su e giù`}
            className="w-7 shrink-0 cursor-grab touch-none text-muted-foreground"
            {...reorder.with.handle(reorder.index)}
          >
            <GripVertical className="h-4 w-4" />
          </IconButton>
        )}
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_11rem_7rem]">
          <Field className="col-span-2 sm:col-span-1" label={nested ? "Nome dell'alternativa" : "Nome del pasto"} maxLength={120} value={meal.name} onChange={(v) => set({ name: v })} />
          <SelectField label="Tipo di pasto" value={meal.meal_type} onChange={(v) => set({ meal_type: v as MealType })} options={Object.entries(MEAL_LABELS)} />
          <Field label="Ora" type="time" value={meal.time_of_day ?? ""} onChange={(v) => set({ time_of_day: v || null })} />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton label={`Altre azioni per ${name}`}><MoreHorizontal className="h-4 w-4" /></IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {onDuplicate && <DropdownMenuItem onSelect={onDuplicate}>Duplica pasto</DropdownMenuItem>}
            {copyTo.map((d) => <DropdownMenuItem key={d.id} onSelect={d.copy}>Copia in {d.name.trim() || "giornata senza nome"}</DropdownMenuItem>)}
            {!nested && <DropdownMenuSeparator />}
            <DropdownMenuItem className="text-destructive" onSelect={onRemove}>{nested ? "Elimina alternativa" : "Elimina pasto"}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
        <label className="flex items-center gap-2">
          <Checkbox
            checked={meal.is_flexible}
            onCheckedChange={(v) =>
              onChange((m) => {
                if (v !== true) return { ...m, is_flexible: false };
                // Si parte da quanto c'era già nel pasto.
                const now = mealTotals(m).values;
                const own = (n: number | undefined) => (n === undefined ? null : Math.round(n));
                return { ...m, is_flexible: true, kcal: own(now.kcal), protein_g: own(now.protein_g), carbs_g: own(now.carbs_g), fat_g: own(now.fat_g), fiber_g: own(now.fiber_g) };
              })
            }
          />
          Pasto libero: solo obiettivo, gli alimenti li sceglie l'atleta
        </label>
        <span className="text-muted-foreground tabular-nums">{nutrientText(values)}</span>
      </div>

      {byHand && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {OWN.map(([key, label, unit]) => <NumberField key={key} label={label} unit={unit} value={meal[key]} onChange={(v) => set({ [key]: v })} />)}
        </div>
      )}
      {!meal.is_flexible && (
        <>
          <ul ref={items.listRef} aria-label={`Alimenti di ${name}`} className="divide-y divide-border/60 border-y border-border/60 empty:hidden">
            {meal.items.map((item, i) => (
              <ItemRow
                key={item.id}
                item={item}
                index={i}
                reorder={items}
                onChange={(next, tag) => setItem(item.id, next, tag)}
                onDuplicate={() => onChange((m) => ({ ...m, items: m.items.flatMap((x) => (x.id === item.id ? [x, copyItem(x)] : [x])) }))}
                onRemove={() => onChange((m) => ({ ...m, items: m.items.filter((x) => x.id !== item.id) }))}
              />
            ))}
          </ul>
          <FoodSearch
            label={`Aggiungi alimento a ${name}`}
            placeholder='Alimento e grammi, es. "pollo 150", poi Invio'
            onPick={(food, grams) => {
              const portion = food.portions[0];
              const item = grams !== null ? itemFromFood(food, grams) : portion ? itemFromFood(food, portion.grams, portion.label) : itemFromFood(food, 100);
              onChange((m) => ({ ...m, items: [...m.items, item] }));
            }}
            onPickRecipe={(recipe, amount) => onChange((m) => ({ ...m, items: [...m.items, itemFromRecipe(recipe, amount)] }))}
          />
        </>
      )}
      <details className="text-sm" open={!!meal.description || undefined}>
        <summary className="cursor-pointer text-muted-foreground">Testo e note per l'atleta</summary>
        <div className="mt-2 space-y-2">
          <Textarea rows={2} maxLength={5000} aria-label={`Testo di ${name}`} placeholder="Indicazioni, o il pasto scritto a parole" value={meal.description ?? ""} onChange={(e) => set({ description: e.target.value || null })} />
          <Field label="Nota breve" maxLength={500} value={meal.notes ?? ""} onChange={(v) => set({ notes: v || null })} />
        </div>
      </details>

      {!nested && (
        <div className="space-y-4">
          {meal.alternatives.map((a) => (
            <div key={a.id} className="border-l-2 border-primary/40 pl-4">
              <MealEditor
                meal={a}
                onChange={(change, tag) => onChange((m) => ({ ...m, alternatives: m.alternatives.map((x) => (x.id === a.id ? change(x) : x)) }), tag)}
                onRemove={() => onChange((m) => ({ ...m, alternatives: m.alternatives.filter((x) => x.id !== a.id) }))}
              />
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button" size="sm" variant="ghost" className="gap-1.5"
              onClick={() => onChange((m) => ({ ...m, alternatives: [...m.alternatives, newMeal(`${m.name.trim() || "Pasto"}, alternativa`, m.meal_type)] }))}
            >
              <Plus className="h-4 w-4" /> Pasto alternativo
            </Button>
            {meal.items.length > 0 && (
              <Button
                type="button" size="sm" variant="ghost" className="gap-1.5"
                onClick={() =>
                  onChange((m) => ({ ...m, alternatives: [...m.alternatives, { ...copyMeal({ ...m, alternatives: [] }), name: `${m.name.trim() || "Pasto"}, alternativa` }] }))
                }
              >
                <Copy className="h-4 w-4" /> Alternativa da una copia
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function ItemRow({ item, index, reorder, onChange, onDuplicate, onRemove }: {
  item: PlanItem;
  index: number;
  reorder: Reorder;
  onChange: (next: PlanItem, tag?: string) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const { foods } = useFoods();
  const [swapping, setSwapping] = useState(false);
  const recipe = useRecipes().data?.find((r) => r.id === item.recipe_id);
  const portions = recipe ? recipePortions(recipe) : (foods.find((f) => f.id === item.food_id)?.portions ?? []);
  const setGrams = (grams: number, portion_label: string | null, tag?: string) => onChange(refreshSwaps({ ...item, grams, portion_label }), tag);

  return (
    <li className={`space-y-2 py-2 ${reorder.rowClass(index)}`}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <IconButton
          label={`Riordina ${item.name}: trascina, o usa le frecce su e giù`}
          className="h-9 w-7 shrink-0 cursor-grab touch-none text-muted-foreground"
          {...reorder.handle(index)}
        >
          <GripVertical className="h-4 w-4" />
        </IconButton>
        <div className="min-w-40 flex-1">
          <p className="text-sm font-medium">{item.name}</p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {item.portion_label && `${item.portion_label}, `}{item.grams > 0 && nutrientText(itemNutrients(item))}
          </p>
        </div>
        {portions.length > 0 && (
          <select
            aria-label={`Porzione di ${item.name}`}
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            value={item.portion_label ?? ""}
            onChange={(e) => {
              const portion = portions.find((p) => p.label === e.target.value);
              setGrams(portion?.grams ?? item.grams, portion?.label ?? null);
            }}
          >
            <option value="">in grammi</option>
            {portions.map((p) => <option key={p.label} value={p.label}>{p.label}</option>)}
            {item.portion_label && !portions.some((p) => p.label === item.portion_label) && <option value={item.portion_label}>{item.portion_label}</option>}
          </select>
        )}
        <NumberField
          compact
          unit="g"
          className="w-24"
          label={`Grammi di ${item.name}`}
          value={item.grams}
          invalid={!(item.grams >= 1)}
          onChange={(grams) => setGrams(grams ?? NaN, null, `grammi-${item.id}`)}
        />
        <Button
          type="button" size="sm" variant={swapping ? "secondary" : "ghost"} className="gap-1.5"
          aria-expanded={swapping} aria-label={`Sostituti di ${item.name}: ${item.swaps.length}`}
          onClick={() => setSwapping(!swapping)}
        >
          <ArrowLeftRight className="h-4 w-4" /> {item.swaps.length || "Sostituti"}
        </Button>
        <IconButton label={`Duplica ${item.name}`} className="h-9 w-9" onClick={onDuplicate}><Copy className="h-4 w-4" /></IconButton>
        <IconButton label={`Elimina ${item.name}`} className="h-9 w-9" onClick={onRemove}><Trash2 className="h-4 w-4" /></IconButton>
      </div>
      {swapping && <SwapEditor item={item} onChange={onChange} />}
    </li>
  );
}
