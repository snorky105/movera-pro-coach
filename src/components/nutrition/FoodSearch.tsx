import { useState } from "react";
import { CookingPot, Plus } from "lucide-react";
import { SearchCombobox, type SearchItem } from "@/components/SearchCombobox";
import { FoodForm } from "@/components/nutrition/FoodForm";
import { useFoods } from "@/hooks/useFoods";
import { useRecipes } from "@/hooks/useRecipes";
import { searchFoods, splitGrams, type Food } from "@/lib/foods";
import { normalizeName } from "@/lib/muscles";
import { recipePer100 } from "@/lib/nutrition";
import { formatNumber } from "@/lib/numbers";
import { recipeAmount, type Recipe } from "@/lib/recipes";

const summary = ({ per_100: n }: Food) =>
  `${formatNumber(n.kcal ?? 0, 0)} kcal, P ${formatNumber(n.protein_g ?? 0)}, C ${formatNumber(n.carbs_g ?? 0)}, G ${formatNumber(n.fat_g ?? 0)}`;

/** Aggiunge un alimento: "pollo 150" e Invio. Resta pronto per il successivo. */
export function FoodSearch({ label, placeholder, inputRef, onPick, onPickRecipe }: {
  label: string;
  placeholder: string;
  inputRef?: React.Ref<HTMLInputElement>;
  /** `grams` è null se non sono stati scritti. */
  onPick: (food: Food, grams: number | null) => void;
  /** Se presente, la ricerca propone anche le ricette. `amount` sono porzioni o grammi: vedi recipeAmount. */
  onPickRecipe?: (recipe: Recipe, amount: number | null) => void;
}) {
  const { foods, error, ready } = useFoods();
  const recipes = useRecipes().data;
  const [text, setText] = useState("");
  const [creating, setCreating] = useState(false);
  const { name, grams } = splitGrams(text);
  const pick = (food: Food) => {
    onPick(food, grams);
    setText("");
  };
  const foodItem = (f: Food): SearchItem => ({
    key: f.id,
    label: `${f.name}, per 100 g ${summary(f)}`,
    content: (
      <>
        <span className="flex-1">{f.name}{grams !== null && <span className="text-muted-foreground"> {formatNumber(grams)} g</span>}</span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{summary(f)}</span>
      </>
    ),
    run: () => pick(f),
  });
  const recipeItem = (r: Recipe): SearchItem => {
    const { grams: weight, label: portions } = recipeAmount(r, grams);
    const amount = portions ?? `${formatNumber(weight)} g`;
    const kcal = `${formatNumber(((recipePer100(r.ingredients).kcal ?? 0) * weight) / 100, 0)} kcal`;
    return {
      key: r.id,
      label: `Ricetta ${r.title}, ${amount}, ${kcal}`,
      content: (
        <>
          <CookingPot className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="flex-1">{r.title} <span className="text-muted-foreground">{amount}</span></span>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{kcal}</span>
        </>
      ),
      run: () => {
        onPickRecipe?.(r, grams);
        setText("");
      },
    };
  };
  const searchable = (): (Pick<Food, "key" | "name" | "category" | "own"> & { food?: Food; recipe?: Recipe })[] => [
    ...((onPickRecipe && recipes) || []).map((recipe) => ({ key: normalizeName(recipe.title), name: recipe.title, category: "Ricette", own: true, recipe })),
    ...foods.map((food) => ({ key: food.key, name: food.name, category: food.category, own: food.own, food })),
  ];
  const getItems = (): SearchItem[] =>
    // Prima del catalogo Invio proporrebbe di creare un alimento che c'è già.
    name && ready
      ? [
          ...searchFoods(searchable(), name).map(({ food: f, recipe }) => (recipe ? recipeItem(recipe) : foodItem(f!))),
          {
            key: "nuovo",
            label: `Crea "${name}"`,
            content: <><Plus className="h-4 w-4 shrink-0" />Crea "{name}" tra i tuoi alimenti</>,
            run: () => setCreating(true),
          },
        ]
      : [];

  return (
    <>
      <SearchCombobox label={label} placeholder={placeholder} listLabel="Alimenti trovati" inputRef={inputRef} value={text} onChange={setText} getItems={getItems} />
      {error && <p className="mt-1 text-xs text-destructive">Catalogo non caricato: {error.message}</p>}
      {creating && (
        <FoodForm
          initialName={name}
          onClose={() => setCreating(false)}
          onSaved={(food) => {
            setCreating(false);
            pick(food);
          }}
        />
      )}
    </>
  );
}
