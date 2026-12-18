import { describe, expect, it } from "vitest";
import { resolveDay, trainingDays, weekdayOf, weekOf } from "@/lib/dayType";
import { equivalent, mainNutrient, refreshSwaps, roundGrams, swapCandidates } from "@/lib/equivalence";
import { foodError, itemFromFood, searchFoods, splitGrams, type Food, type FoodValues } from "@/lib/foods";
import { normalizeName } from "@/lib/muscles";
import {
  buildDays, copyDay, firstIssue, daysPayload, dayTotals, fromPayload, energySplit, mealTotals, newDay, newMeal, progress, recipePer100, sumNutrients,
  toNutrients, weekAverage, type DayRow, type MealRow, type Nutrients, type PlanDay, type PlanMeal,
} from "@/lib/nutrition";
import { reuseDays } from "@/lib/nutritionTemplates";
import { daysOf } from "@/lib/plans";
import { itemFromRecipe, perServing, recipeError, recipePortions, type Recipe } from "@/lib/recipes";
import { formatGrams, shoppingList } from "@/lib/shoppingList";

const food = (name: string, per_100: Nutrients, over: Partial<Food> = {}): Food => ({
  id: `id-${name}`, name, category: "Cereali", swap_group: "carboidrati", per_100, portions: [], own: false, key: normalizeName(name), ...over,
});
// Valori del catalogo (supabase/migrations/20261218200000_food_catalog.sql)
const pasta = food("Pasta di semola, cruda", { kcal: 371, protein_g: 13, carbs_g: 71.5, fat_g: 1.5, fiber_g: 3.2 });
const patate = food("Patate, crude", { kcal: 77, protein_g: 2, carbs_g: 15.4, fat_g: 0.1 }, { category: "Tuberi" });
const pane = food("Pane integrale", { kcal: 252, protein_g: 12.4, carbs_g: 36.7, fat_g: 3.5 }, { category: "Pane e forno" });
const pollo = food("Petto di pollo, crudo", { kcal: 120, protein_g: 22.5, carbs_g: 0, fat_g: 2.6 }, { category: "Carne", swap_group: "proteine" });
const olio = food("Olio extravergine d'oliva", { kcal: 884, protein_g: 0, carbs_g: 0, fat_g: 100 }, { category: "Condimenti", swap_group: "grassi" });

const meal = (items: PlanMeal["items"], over: Partial<PlanMeal> = {}): PlanMeal => ({ ...newMeal("Pranzo", "lunch"), items, ...over });
const day = (meals: PlanMeal[], over: Partial<PlanDay> = {}): PlanDay => ({ ...newDay(), meals, ...over });

describe("totali", () => {
  const lunch = meal([itemFromFood(pasta, 80), itemFromFood(olio, 10)]);
  it("alimento, pasto e giornata", () => {
    expect(mealTotals(lunch).values.kcal).toBeCloseTo(296.8 + 88.4);
    expect(mealTotals(lunch).values.carbs_g).toBeCloseTo(57.2);
    expect(dayTotals(day([lunch, lunch])).values.kcal).toBeCloseTo(770.4);
  });
  it("un valore sconosciuto rende la somma parziale, non la azzera", () => {
    const { values, partial } = mealTotals(lunch); // l'olio non riporta la fibra
    expect(values.fiber_g).toBeCloseTo(2.56);
    expect(partial).toContain("fiber_g");
    expect(partial).not.toContain("kcal");
    expect(values.iron_mg).toBeUndefined();
    expect(sumNutrients([]).partial).toEqual([]);
  });
  it("pasto flessibile: vale l'obiettivo; le alternative non si sommano; i pasti vuoti non contano", () => {
    const free = meal([], { is_flexible: true, kcal: 700, protein_g: 40, carbs_g: 80, fat_g: 20, fiber_g: 8 });
    expect(mealTotals(free).values).toMatchObject({ kcal: 700, protein_g: 40 });
    const totals = dayTotals(day([meal([itemFromFood(pollo, 100)], { alternatives: [free] }), newMeal("Cena", "dinner")]));
    expect(totals.values.kcal).toBe(120);
    expect(totals.partial).not.toContain("kcal");
  });
  it("media settimanale pesata sui giorni reali", () => {
    const on = day([meal([], { is_flexible: true, kcal: 2500 })]);
    const off = day([meal([], { is_flexible: true, kcal: 1800 })]);
    expect(weekAverage([on, off, on, off, on, off, off]).values.kcal).toBeCloseTo((3 * 2500 + 4 * 1800) / 7);
    expect(weekAverage([null, null]).values).toEqual({});
  });
  it("obiettivo: entro il 5% è raggiunto", () => {
    expect(progress(1900, 2000)).toMatchObject({ state: "ok", left: 100 });
    expect(progress(1890, 2000)?.state).toBe("under");
    expect(progress(2110, 2000)).toMatchObject({ state: "over", left: -110 });
    expect(progress(undefined, 2000)).toMatchObject({ state: "under", actual: 0 });
    expect(progress(100, null)).toBeNull();
  });
  it("quote di energia", () => {
    expect(energySplit({ protein_g: 25, carbs_g: 50, fat_g: 10 })).toEqual({ protein_g: 100 / 390, carbs_g: 200 / 390, fat_g: 90 / 390 });
    expect(energySplit({ kcal: 100 })).toBeNull();
  });
  it("dal database passano solo nutrienti noti e numerici", () => {
    expect(toNutrients({ kcal: 10, iron_mg: "2", altro: 5, zinc_mg: null })).toEqual({ kcal: 10 });
    expect(toNutrients(null)).toEqual({});
  });
});

describe("equivalenze", () => {
  it("riconosce il nutriente guida", () => {
    expect([pasta, pollo, olio].map((f) => mainNutrient(f.per_100))).toEqual(["carbs_g", "protein_g", "fat_g"]);
    expect(mainNutrient({ kcal: 0 })).toBe("kcal");
  });
  it("pareggia i carboidrati e misura lo scarto di calorie", () => {
    const e = equivalent(itemFromFood(pasta, 80), patate.per_100)!;
    expect(e).toMatchObject({ grams: 370, basis: "carbs_g", warning: false }); // 57,2 g di carboidrati
    expect(e.kcalDelta).toBeCloseTo((77 * 370) / (371 * 80) - 1);
  });
  it("si può scegliere il nutriente", () => {
    expect(equivalent({ ...itemFromFood(pasta, 80), swap_basis: "kcal" }, patate.per_100)?.grams).toBe(385);
  });
  it("nessuna porzione assurda: senza il nutriente guida non c'è equivalente", () => {
    expect(equivalent(itemFromFood(pasta, 80), pollo.per_100)).toBeNull();
    expect(equivalent(itemFromFood(pollo, 300), patate.per_100)).toBeNull(); // servirebbero oltre 3 kg
  });
  it("segnala uno scarto di calorie alto", () => {
    expect(equivalent(itemFromFood(pollo, 100), { kcal: 254, protein_g: 17.2, carbs_g: 0, fat_g: 20 })?.warning).toBe(true);
  });
  it("arrotonda a ciò che si pesa", () => {
    expect([0.2, 13.4, 22, 23, 152].map(roundGrams)).toEqual([1, 13, 20, 25, 150]);
  });
  it("propone lo stesso gruppo, dal più vicino per calorie", () => {
    const found = swapCandidates(itemFromFood(pasta, 80), [pasta, pollo, pane, patate, olio]);
    expect(found.map((f) => f.food.name)).toEqual(["Patate, crude", "Pane integrale"]);
    expect(swapCandidates({ ...itemFromFood(pasta, 80), swap_group: null }, [patate])).toEqual([]);
  });
  it("cambiando la quantità i sostituti seguono, gli altri restano", () => {
    const item = { ...itemFromFood(pasta, 160), swaps: [itemFromFood(patate, 370), itemFromFood(pollo, 99)] };
    expect(refreshSwaps(item).swaps.map((s) => s.grams)).toEqual([745, 99]);
  });
});

describe("giornate ON e OFF", () => {
  const rule = (id: string, kind: PlanDay["kind"], weekdays: number[] = [], workout_block_id: string | null = null) => ({ id, kind, weekdays, workout_block_id });
  const on = rule("on", "training");
  const off = rule("off", "rest");
  const legs = rule("legs", "training", [], "gambe");
  const sunday = rule("sunday", "any", [7]);
  // 14 dicembre 2026 = lunedì
  const training = new Map([["2026-12-14", []], ["2026-12-16", ["gambe"]], ["2026-12-20", []]]);
  const at = (days: ReturnType<typeof rule>[], date: string, choice?: string) => {
    const r = resolveDay(days, date, { training, choice });
    return r && [r.day.id, r.reason];
  };
  it("segue il calendario degli allenamenti", () => {
    expect(at([on, off, legs, sunday], "2026-12-14")).toEqual(["on", "training"]);
    expect(at([on, off, legs, sunday], "2026-12-15")).toEqual(["off", "rest"]);
    expect(at([on, off, legs, sunday], "2026-12-16")).toEqual(["legs", "training"]);
  });
  it("il giorno della settimana prevale sul calendario, la scelta dell'atleta su tutto", () => {
    expect(at([on, off, sunday], "2026-12-20")).toEqual(["sunday", "weekday"]);
    expect(at([on, off, sunday], "2026-12-20", "off")).toEqual(["off", "choice"]);
    expect(at([on, off], "2026-12-14", "eliminata")).toEqual(["on", "training"]);
  });
  it("trova sempre una giornata, se ce n'è una", () => {
    expect(at([on, rule("base", "any")], "2026-12-15")).toEqual(["base", "any"]);
    expect(at([on], "2026-12-15")).toEqual(["on", "any"]);
    expect(at([sunday, on], "2026-12-15")).toEqual(["on", "any"]);
    expect(at([], "2026-12-15")).toBeNull();
  });
  it("le schede archiviate non contano nei giorni futuri", () => {
    const p = (d: string, status: "active" | "archived", block_id: string | null = null) => ({ day: d, block_id, plan: { title: "S", status } });
    const days = trainingDays([p("2026-12-10", "archived"), p("2026-12-20", "archived"), p("2026-12-21", "active", "b")], "2026-12-18");
    expect([...days]).toEqual([["2026-12-10", []], ["2026-12-21", ["b"]]]);
  });
  it("settimana da lunedì a domenica", () => {
    expect([weekdayOf("2026-12-14"), weekdayOf("2026-12-20")]).toEqual([1, 7]);
    expect(weekOf("2026-12-20")).toEqual(weekOf("2026-12-14"));
    expect(weekOf("2026-12-16")[6]).toBe("2026-12-20");
  });
});

describe("ricette", () => {
  const recipe: Recipe = {
    id: "r", title: "Pasta e pollo", instructions: "Cuoci.", servings: 2, prep_min: 20,
    ingredients: [{ food_id: pasta.id, name: pasta.name, category: "Cereali", grams: 160, per_100: pasta.per_100 }, { food_id: pollo.id, name: pollo.name, category: "Carne", grams: 240, per_100: pollo.per_100 }],
  };
  it("una porzione vale la sua parte di ingredienti", () => {
    const item = itemFromRecipe(recipe);
    expect(item).toMatchObject({ grams: 200, portion_label: "1 porzione", recipe_id: "r" });
    expect(mealTotals(meal([item])).values.kcal).toBeCloseTo((371 * 1.6 + 120 * 2.4) / 2);
  });
  it("un numero piccolo sono porzioni, uno grande grammi", () => {
    expect(itemFromRecipe(recipe, 2)).toMatchObject({ grams: 400, portion_label: "2 porzioni" });
    expect(itemFromRecipe(recipe, 0.5)).toMatchObject({ grams: 100, portion_label: "0,5 porzioni" });
    expect(itemFromRecipe(recipe, 350)).toMatchObject({ grams: 350, portion_label: null });
    expect(recipePortions(recipe).map((p) => p.grams)).toEqual([100, 200, 300, 400]);
    expect(perServing(recipe).kcal).toBeCloseTo(440.8);
  });
  it("un nutriente che manca in un ingrediente resta sconosciuto", () => {
    expect(recipePer100(recipe.ingredients).fiber_g).toBeUndefined();
    expect(recipePer100([])).toEqual({});
  });
  it("controlli", () => {
    expect(recipeError(recipe)).toBeNull();
    expect(recipeError({ ...recipe, ingredients: [] })).toMatch(/ingrediente/);
    expect(recipeError({ ...recipe, servings: 0 })).toMatch(/porzioni/);
    expect(recipeError({ ...recipe, prep_min: 0.5 })).toMatch(/minuti/);
    expect(recipeError({ ...recipe, servings: 0.05 })).toMatch(/5 kg/);
  });

  it("la spesa somma lo stesso alimento tra pasti, giorni e ricette", () => {
    const lunch = meal([itemFromFood(pasta, 80)]);
    const { groups, uncounted } = shoppingList([
      { meal: lunch }, { meal: lunch }, { meal: meal([itemFromRecipe(recipe)]) }, { meal: meal([], { is_flexible: true }) },
    ]);
    expect(groups.map((g) => [g.category, g.items.map((i) => [i.name, i.grams])])).toEqual([
      ["Carne", [["Petto di pollo, crudo", 120]]],
      ["Cereali", [["Pasta di semola, cruda", 240]]],
    ]);
    expect(uncounted).toBe(1);
  });
  it("la spesa segue sostituzioni, alternative e pasti saltati", () => {
    const lunch = meal([itemFromFood(pasta, 80)], { alternatives: [meal([itemFromFood(pollo, 150)])] });
    const grams = (choice: Parameters<typeof shoppingList>[0][number]["choice"]) =>
      shoppingList([{ meal: lunch, choice }]).groups.flatMap((g) => g.items.map((i) => [i.name, i.grams]));
    const base = { status: "planned" as const, alternative_id: null, swaps: [] };
    expect(grams({ ...base, swaps: [{ item_id: lunch.items[0].id, item: itemFromFood(patate, 370) }] })).toEqual([["Patate, crude", 370]]);
    expect(grams({ ...base, alternative_id: lunch.alternatives[0].id })).toEqual([["Petto di pollo, crudo", 150]]);
    expect(grams({ ...base, status: "skipped" })).toEqual([]);
  });
  it("pesi leggibili", () => {
    expect([1250, 320.4, 0.3].map(formatGrams)).toEqual(["1,25 kg", "320 g", "1 g"]);
  });
});

describe("alimenti", () => {
  const foods = [pasta, food("Crema di pasta di mandorle", {}), pane, patate, food("Patate dolci, crude", {}), food("Tè", {}), olio];
  const names = (q: string) => searchFoods(foods, q).map((f) => f.name);
  it("ricerca per inizio, parole in qualsiasi ordine, accenti e categoria", () => {
    expect(names("pasta")).toEqual(["Pasta di semola, cruda", "Crema di pasta di mandorle"]);
    expect(names("crude patate")).toEqual(["Patate, crude", "Patate dolci, crude"]);
    expect(names("te")[0]).toBe("Tè");
    expect(names("oliva")).toEqual(["Olio extravergine d'oliva"]);
    expect(names("tuberi")).toEqual(["Patate, crude"]);
    expect(names("  ")).toEqual([]);
  });
  it("nome e grammi insieme", () => {
    expect(splitGrams("pollo 150")).toEqual({ name: "pollo", grams: 150 });
    expect(splitGrams("riso  80,5 g")).toEqual({ name: "riso", grams: 80.5 });
    expect(splitGrams("farina 00")).toEqual({ name: "farina 00", grams: null });
    expect(splitGrams("yogurt 2%")).toEqual({ name: "yogurt 2%", grams: null });
    expect(splitGrams("150")).toEqual({ name: "150", grams: null });
  });
  it("un'etichetta impossibile è rifiutata", () => {
    const ok: FoodValues = { name: "Bresaola", category: null, swap_group: null, kcal: 151, protein_g: 32, carbs_g: 0.4, fat_g: 2, fiber_g: null, micros: {}, portions: [] };
    expect(foodError(ok)).toBeNull();
    expect(foodError({ ...ok, carbs_g: 80 })).toMatch(/100 g/);
    expect(foodError({ ...ok, kcal: NaN })).toMatch(/obbligatori/);
    expect(foodError({ ...ok, name: " " })).toMatch(/nome/);
  });
});

describe("piano: lettura, controlli e copie", () => {
  it("ricostruisce l'albero nell'ordine giusto", () => {
    const { swaps: _s, ...i } = itemFromFood(pasta, 80);
    const { items: _i, alternatives: _a, ...m } = newMeal("Pranzo", "lunch");
    const { meals: _m, ...d } = newDay("ON", "training");
    const rows: MealRow[] = [
      { ...m, id: "alt", name: "Fuori", position: 0, day_id: d.id, alternative_to: "m1", items: [] },
      { ...m, id: "m2", name: "Cena", position: 1, day_id: d.id, alternative_to: null, items: [] },
      {
        ...m, id: "m1", position: 0, day_id: d.id, alternative_to: null,
        items: [
          { ...i, id: "s1", name: "Riso", position: 0, alternative_to: "i1" },
          { ...i, id: "i2", name: "Olio", position: 1, alternative_to: null },
          { ...i, id: "i1", position: 0, alternative_to: null },
        ],
      },
    ];
    const [built] = buildDays([{ ...d, position: 0 } as DayRow], rows);
    expect(built.meals.map((x) => x.name)).toEqual(["Pranzo", "Cena"]);
    expect(built.meals[0].alternatives.map((x) => x.name)).toEqual(["Fuori"]);
    expect(built.meals[0].items.map((x) => [x.name, x.swaps.map((y) => y.name)])).toEqual([["Pasta di semola, cruda", ["Riso"]], ["Olio", []]]);
    expect(built).not.toHaveProperty("position");
  });
  it("salvando, i totali del pasto vanno con lui", () => {
    const [saved] = daysPayload([day([meal([itemFromFood(pasta, 80)])])]) as unknown as PlanDay[];
    expect(saved.meals[0]).toMatchObject({ kcal: 297, protein_g: 10.4, carbs_g: 57.2 });
  });
  it("controlla nomi, giorni doppi e grammi", () => {
    expect(firstIssue([])?.message).toMatch(/almeno una/);
    expect(firstIssue([day([meal([itemFromFood(pasta, 80)])])])).toBeNull();
    expect(firstIssue([day([], { weekdays: [1] }), day([], { weekdays: [1] })])?.message).toMatch(/una sola giornata/);
    expect(firstIssue([day([meal([itemFromFood(pasta, 0)])])])?.message).toMatch(/grammi di "Pasta/);
    expect(firstIssue([day([meal([itemFromFood(pasta, NaN)])])])?.message).toMatch(/grammi/);
    expect(firstIssue([day([meal([itemFromFood(pasta, 80)], { name: " " })])])?.message).toMatch(/nome/);
  });
  it("i pasti vuoti non si salvano, quelli liberi vogliono le calorie", () => {
    const [saved] = daysPayload([day([newMeal("Merenda", "snack_pm"), meal([itemFromFood(pasta, 80)])])]) as unknown as PlanDay[];
    expect(saved.meals.map((m) => m.name)).toEqual(["Pranzo"]);
    expect(firstIssue([day([newMeal("", "other")])])).toBeNull();
    expect(firstIssue([day([meal([], { is_flexible: true })])])?.message).toMatch(/calorie/);
  });
  it("le copie hanno id nuovi ovunque", () => {
    const original = day([meal([{ ...itemFromFood(pasta, 80), swaps: [itemFromFood(patate, 370)] }], { alternatives: [meal([])] })], { weekdays: [1], workout_block_id: "b" });
    const ids = (d: PlanDay) => [d.id, ...d.meals.flatMap((m) => [m.id, ...m.alternatives.map((a) => a.id), ...m.items.flatMap((i) => [i.id, ...i.swaps.map((s) => s.id)])])];
    const copy = copyDay(original, "Copia");
    expect(new Set([...ids(original), ...ids(copy)]).size).toBe(10);
    expect(copy).toMatchObject({ name: "Copia", weekdays: [] });
    expect(reuseDays([original])[0]).toMatchObject({ weekdays: [1], workout_block_id: null });
    expect(reuseDays([original], true)[0].workout_block_id).toBe("b");
  });
  it("da un modello i totali si ricalcolano, quelli scritti a mano restano", () => {
    const [d] = fromPayload(daysPayload([day([meal([itemFromFood(pasta, 80)]), meal([], { description: "Pizza", kcal: 900 })])]));
    expect(d.meals.map((m) => m.kcal)).toEqual([null, 900]);
    expect(dayTotals(d).values.kcal).toBeCloseTo(1196.8);
  });
  it("i piani vecchi si aprono come giornate", () => {
    const old = (name: string, day_of_week: number | null) => ({ ...newMeal(name, "lunch"), day_of_week, kcal: 700, day_id: null, alternative_to: null, position: 0, items: [] });
    const plan = { days: [], meals: [old("Colazione", null), old("Pranzo del lunedì", 1)], kcal_target: 2200, protein_g: 160, carbs_g: null, fat_g: null };
    const days = daysOf(plan);
    expect(days.map((d) => [d.name, d.weekdays, d.meals.map((m) => m.name)])).toEqual([
      ["Ogni giorno", [], ["Colazione"]], ["Lunedì", [1], ["Colazione", "Pranzo del lunedì"]],
    ]);
    expect(dayTotals(days[1]).values.kcal).toBe(1400);
    expect(days[0].kcal_target).toBe(2200);
  });
});
