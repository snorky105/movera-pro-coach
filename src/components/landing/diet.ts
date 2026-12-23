/** Valori per 100 g, come nel catalogo public.foods. */
const FOODS = {
  avena: { name: "Fiocchi d'avena", kcal: 379, protein: 13.2, carbs: 57.6, fat: 6.5 },
  yogurt: { name: "Yogurt greco 2%", kcal: 73, protein: 9.9, carbs: 3.9, fat: 1.9 },
  banana: { name: "Banana", kcal: 89, protein: 1.1, carbs: 20.2, fat: 0.3 },
  mela: { name: "Mela", kcal: 52, protein: 0.3, carbs: 11.4, fat: 0.2 },
  riso: { name: "Riso bianco", kcal: 365, protein: 7.1, carbs: 78.7, fat: 0.7 },
  pollo: { name: "Petto di pollo", kcal: 120, protein: 22.5, carbs: 0, fat: 2.6 },
  zucchine: { name: "Zucchine", kcal: 17, protein: 1.2, carbs: 2.1, fat: 0.3 },
  salmone: { name: "Salmone", kcal: 208, protein: 20.4, carbs: 0, fat: 13.4 },
  merluzzo: { name: "Merluzzo", kcal: 82, protein: 17.8, carbs: 0, fat: 0.7 },
  patate: { name: "Patate", kcal: 77, protein: 2, carbs: 15.4, fat: 0.1 },
  spinaci: { name: "Spinaci", kcal: 23, protein: 2.9, carbs: 1.4, fat: 0.4 },
  olio: { name: "Olio extravergine d'oliva", kcal: 884, protein: 0, carbs: 0, fat: 100 },
};
type FoodId = keyof typeof FOODS;
type Item = { food: FoodId; grams: number; swap?: string };
export type DietDay = { name: string; meals: { name: string; items: Item[] }[] };

/** Giornata inventata: i sostituti hanno circa le stesse calorie dell'alimento previsto. */
export const ON_DAY: DietDay = {
  name: "Giornata ON",
  meals: [
    { name: "Colazione", items: [{ food: "avena", grams: 80 }, { food: "yogurt", grams: 200 }, { food: "banana", grams: 120 }] },
    { name: "Pranzo", items: [{ food: "riso", grams: 100, swap: "pasta di semola, 100 g" }, { food: "pollo", grams: 180, swap: "merluzzo, 260 g" }, { food: "zucchine", grams: 200 }, { food: "olio", grams: 10 }] },
    { name: "Cena", items: [{ food: "salmone", grams: 150 }, { food: "patate", grams: 350, swap: "riso bianco, 75 g" }, { food: "spinaci", grams: 150 }, { food: "olio", grams: 10 }] },
  ],
};
export const OFF_DAY: DietDay = {
  name: "Giornata OFF",
  meals: [
    { name: "Colazione", items: [{ food: "avena", grams: 50 }, { food: "yogurt", grams: 200 }, { food: "mela", grams: 150 }] },
    { name: "Pranzo", items: [{ food: "riso", grams: 60, swap: "pasta di semola, 60 g" }, { food: "pollo", grams: 180, swap: "merluzzo, 260 g" }, { food: "zucchine", grams: 200 }, { food: "olio", grams: 10 }] },
    { name: "Cena", items: [{ food: "merluzzo", grams: 250, swap: "petto di pollo, 170 g" }, { food: "patate", grams: 200, swap: "riso bianco, 40 g" }, { food: "spinaci", grams: 150 }, { food: "olio", grams: 10 }] },
  ],
};

export const foodName = (id: FoodId) => FOODS[id].name;

export function dietTotals(day: DietDay) {
  const items = day.meals.flatMap((m) => m.items);
  const sum = (key: "kcal" | "protein" | "carbs" | "fat") =>
    Math.round(items.reduce((s, i) => s + (FOODS[i.food][key] * i.grams) / 100, 0));
  return { kcal: sum("kcal"), protein: sum("protein"), carbs: sum("carbs"), fat: sum("fat") };
}

/** Grammi di ogni alimento per le giornate indicate, in ordine alfabetico. */
export function weekShopping(days: DietDay[]) {
  const grams = new Map<FoodId, number>();
  for (const i of days.flatMap((d) => d.meals.flatMap((m) => m.items))) grams.set(i.food, (grams.get(i.food) ?? 0) + i.grams);
  return [...grams]
    .map(([food, total]) => ({ name: foodName(food), grams: total }))
    .sort((a, b) => a.name.localeCompare(b.name, "it"));
}
