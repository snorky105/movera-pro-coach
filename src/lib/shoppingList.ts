import { supabase } from "@/integrations/supabase/client";
import { addDays } from "@/lib/dates";
import { normalizeName } from "@/lib/muscles";
import { totalGrams, type PlanMeal } from "@/lib/nutrition";
import { formatNumber } from "@/lib/numbers";
import { unwrap } from "@/lib/query";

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
 * Conta ciò che il piano indica per primo, non sostituti e alternative. Le ricette si scompongono
 * negli ingredienti. I pesi sono a crudo e al netto degli scarti.
 */
export function shoppingList(meals: Pick<PlanMeal, "items" | "is_flexible">[]): ShoppingList {
  const found = new Map<string, ShoppingItem>();
  let uncounted = 0;
  const add = (name: string, category: string | null, grams: number) => {
    // Per nome e non per id: un alimento eliminato dal catalogo resta lo stesso alimento.
    const key = normalizeName(name);
    const known = found.get(key);
    if (known) known.grams += grams;
    else found.set(key, { key, name, category: category ?? OTHER, grams });
  };
  for (const { items, is_flexible } of meals) {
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

/* ---------- Spunte: private dell'atleta, una riga per settimana ---------- */

export const shoppingKey = (athleteId: string, monday: string) => ["shopping-list", athleteId, monday];

export async function fetchChecked(athleteId: string, monday: string): Promise<string[]> {
  const row = unwrap(await supabase.from("shopping_lists").select("checked").eq("athlete_id", athleteId).eq("from_day", monday).maybeSingle());
  return row?.checked ?? [];
}

export async function saveChecked(athleteId: string, monday: string, checked: string[]) {
  unwrap(
    await supabase
      .from("shopping_lists")
      .upsert({ athlete_id: athleteId, from_day: monday, to_day: addDays(monday, 6), checked }, { onConflict: "athlete_id,from_day,to_day" }),
  );
}
