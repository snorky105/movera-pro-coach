import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { NumberField } from "@/components/nutrition/fields";
import { FoodSearch } from "@/components/nutrition/FoodSearch";
import { IconButton } from "@/components/plans/ExerciseEditor";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { ingredientFrom } from "@/lib/foods";
import { nutrientText } from "@/lib/macros";
import { itemNutrients } from "@/lib/nutrition";
import { formatNumber } from "@/lib/numbers";
import { perServing, recipeError, saveRecipe, servingGrams, type Recipe, type RecipeValues } from "@/lib/recipes";

const EMPTY: RecipeValues = { title: "", instructions: null, servings: 1, prep_min: null, ingredients: [] };

/** Ricetta del nutrizionista: ingredienti a crudo, con i valori di una porzione mentre si scrive. */
export function RecipeEditor({ recipe, onClose }: { recipe?: Recipe; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState<RecipeValues>(() => {
    if (!recipe) return EMPTY;
    const { id: _id, ...values } = recipe;
    return values;
  });
  const set = (patch: Partial<RecipeValues>) => setValue((v) => ({ ...v, ...patch }));
  const { ingredients, servings } = value;
  const ready = ingredients.length > 0 && servings > 0 && ingredients.every((i) => i.grams > 0);

  const { mutate, isPending } = useMutation({
    mutationFn: () => saveRecipe(recipe?.id ?? null, value),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["recipes"] });
      toast({ title: "Ricetta salvata" });
      onClose();
    },
    onError: (e) => toast({ title: "Ricetta non salvata", description: e.message, variant: "destructive" }),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const problem = recipeError(value);
    if (problem) toast({ title: "Controlla i dati", description: problem, variant: "destructive" });
    else mutate();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
      {/* Clic fuori ed Esc non devono far perdere gli ingredienti già scritti. */}
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto" onInteractOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{recipe ? "Modifica ricetta" : "Nuova ricetta"}</DialogTitle>
          <DialogDescription>
            Pesa gli ingredienti a crudo.{recipe && " I piani che la usano già non cambiano."}
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={submit}
          // Invio dopo i grammi di un ingrediente non deve salvare una ricetta a metà.
          onKeyDown={(e) => e.key === "Enter" && e.target instanceof HTMLInputElement && e.preventDefault()}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_7rem]">
            <Field className="col-span-2 sm:col-span-1" label="Nome della ricetta" maxLength={120} value={value.title} onChange={(title) => set({ title })} />
            <NumberField label="Porzioni" value={servings} onChange={(n) => set({ servings: n ?? NaN })} />
            <NumberField label="Tempo" unit="min" value={value.prep_min} onChange={(prep_min) => set({ prep_min })} />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-medium">Ingredienti, per tutta la ricetta</p>
            <ul aria-label="Ingredienti" className="divide-y divide-border/60 border-y border-border/60 empty:hidden">
              {ingredients.map((i, n) => (
                <li key={n} className="flex flex-wrap items-center gap-2 py-2">
                  <div className="min-w-40 flex-1">
                    <p className="text-sm font-medium">{i.name}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">{i.grams > 0 && nutrientText(itemNutrients(i))}</p>
                  </div>
                  <NumberField
                    compact
                    unit="g"
                    className="w-24"
                    label={`Grammi di ${i.name}`}
                    value={i.grams}
                    invalid={!(i.grams >= 1)}
                    onChange={(grams) => set({ ingredients: ingredients.map((x, m) => (m === n ? { ...x, grams: grams ?? NaN } : x)) })}
                  />
                  <IconButton label={`Togli ${i.name}`} className="h-9 w-9" onClick={() => set({ ingredients: ingredients.filter((_, m) => m !== n) })}>
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                </li>
              ))}
            </ul>
            <FoodSearch
              label="Aggiungi ingrediente"
              placeholder='Ingrediente e grammi, es. "farina 250", poi Invio'
              onPick={(food, grams) => setValue((v) => ({ ...v, ingredients: [...v.ingredients, ingredientFrom(food, grams ?? food.portions[0]?.grams ?? 100)] }))}
            />
          </div>
          {ready && (
            <p className="text-sm tabular-nums" aria-live="polite">
              Una porzione: {formatNumber(servingGrams(value), 0)} g a crudo, {nutrientText(perServing(value))}
            </p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="recipe-instructions" className="text-xs">Preparazione (la vede l'atleta)</Label>
            <Textarea id="recipe-instructions" rows={4} maxLength={5000} value={value.instructions ?? ""} onChange={(e) => set({ instructions: e.target.value || null })} />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>Annulla</Button>
            <Button type="submit" disabled={isPending}>{isPending ? "Salvataggio..." : "Salva ricetta"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
