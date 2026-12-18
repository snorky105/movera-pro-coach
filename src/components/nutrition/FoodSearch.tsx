import { useState } from "react";
import { Plus } from "lucide-react";
import { SearchCombobox, type SearchItem } from "@/components/SearchCombobox";
import { FoodForm } from "@/components/nutrition/FoodForm";
import { useFoods } from "@/hooks/useFoods";
import { searchFoods, splitGrams, type Food } from "@/lib/foods";
import { formatNumber } from "@/lib/numbers";

const summary = ({ per_100: n }: Food) =>
  `${formatNumber(n.kcal ?? 0, 0)} kcal, P ${formatNumber(n.protein_g ?? 0)}, C ${formatNumber(n.carbs_g ?? 0)}, G ${formatNumber(n.fat_g ?? 0)}`;

/** Aggiunge un alimento: "pollo 150" e Invio. Resta pronto per il successivo. */
export function FoodSearch({ label, placeholder, inputRef, onPick }: {
  label: string;
  placeholder: string;
  inputRef?: React.Ref<HTMLInputElement>;
  /** `grams` è null se non sono stati scritti. */
  onPick: (food: Food, grams: number | null) => void;
}) {
  const { foods, error, ready } = useFoods();
  const [text, setText] = useState("");
  const [creating, setCreating] = useState(false);
  const { name, grams } = splitGrams(text);
  const pick = (food: Food) => {
    onPick(food, grams);
    setText("");
  };
  const getItems = (): SearchItem[] =>
    // Prima del catalogo Invio proporrebbe di creare un alimento che c'è già.
    name && ready
      ? [
          ...searchFoods(foods, name).map((f) => ({
            key: f.id,
            label: `${f.name}, per 100 g ${summary(f)}`,
            content: (
              <>
                <span className="flex-1">{f.name}{grams !== null && <span className="text-muted-foreground"> {formatNumber(grams)} g</span>}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{summary(f)}</span>
              </>
            ),
            run: () => pick(f),
          })),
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
