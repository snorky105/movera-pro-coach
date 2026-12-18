import { normalizeName } from "@/lib/muscles";
import { totalGrams, type PlanItem, type PlanMeal } from "@/lib/nutrition";
import { formatNumber } from "@/lib/numbers";

/** Sostituzione scelta dall'atleta: la voce del piano e ciò che mangia al suo posto. */
export type Swap = { item_id: string; item: PlanItem };
export type MealChoice = {
  status: "planned" | "done" | "partial" | "skipped";
  alternative_id: string | null;
  swaps: Swap[];
};

/** Il pasto come lo mangia l'atleta: l'alternativa scelta, con gli alimenti sostituiti. */
export function chosenMeal(meal: PlanMeal, choice?: Pick<MealChoice, "alternative_id" | "swaps">): PlanMeal {
  const base = meal.alternatives.find((a) => a.id === choice?.alternative_id) ?? meal;
  if (!choice?.swaps.length) return base;
  return { ...base, items: base.items.map((i) => choice.swaps.find((s) => s.item_id === i.id)?.item ?? i) };
}

export type ShoppingItem = {
  /** Riconosce la voce nelle spunte salvate. */
  key: string;
  name: string;
  category: string;
  grams: number;
};
export type ShoppingList = {
  groups: { category: string; items: ShoppingItem[] }[];
  /** Pasti che non si possono sommare: flessibili, o scritti a parole. */
  uncounted: number;
};

const OTHER = "Altro";

/**
 * Somma gli alimenti dei pasti di un periodo, un elemento per ogni volta che il pasto ricorre.
 * Le ricette si scompongono negli ingredienti. I pesi sono a crudo e al netto degli scarti.
 */
export function shoppingList(meals: { meal: PlanMeal; choice?: MealChoice }[]): ShoppingList {
  const found = new Map<string, ShoppingItem>();
  let uncounted = 0;
  const add = (name: string, category: string | null, grams: number) => {
    // Per nome e non per id: un alimento eliminato dal catalogo resta lo stesso alimento.
    const key = normalizeName(name);
    const known = found.get(key);
    if (known) known.grams += grams;
    else found.set(key, { key, name, category: category ?? OTHER, grams });
  };
  for (const { meal, choice } of meals) {
    if (choice?.status === "skipped") continue;
    const { items, is_flexible } = chosenMeal(meal, choice);
    if (is_flexible || !items.length) {
      uncounted++;
      continue;
    }
    for (const item of items) {
      const total = totalGrams(item.ingredients ?? []);
      if (total) for (const i of item.ingredients!) add(i.name, i.category, (i.grams * item.grams) / total);
      else add(item.name, item.category, item.grams);
    }
  }
  const groups = new Map<string, ShoppingItem[]>();
  for (const item of [...found.values()].sort((a, b) => a.name.localeCompare(b.name, "it")))
    groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  return {
    groups: [...groups]
      .map(([category, items]) => ({ category, items }))
      .sort((a, b) => Number(a.category === OTHER) - Number(b.category === OTHER) || a.category.localeCompare(b.category, "it")),
    uncounted,
  };
}

/** Es. "1,25 kg" o "320 g". */
export const formatGrams = (grams: number) =>
  grams >= 1000 ? `${formatNumber(grams / 1000, 2)} kg` : `${formatNumber(Math.max(1, Math.round(grams)), 0)} g`;
