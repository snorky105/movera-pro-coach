import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { NumberField, SelectField } from "@/components/nutrition/fields";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { FOOD_CATEGORIES, foodError, saveFood, SWAP_GROUPS, type Food, type FoodValues } from "@/lib/foods";
import { normalizeName } from "@/lib/muscles";
import { MICROS, type MicroKey, type Nutrients } from "@/lib/nutrition";

const MACROS = [["kcal", "Calorie", "kcal"], ["protein_g", "Proteine", "g"], ["carbs_g", "Carboidrati", "g"], ["fat_g", "Grassi", "g"], ["fiber_g", "Fibre", "g"]] as const;

/** Alimento proprio del nutrizionista, copiato dall'etichetta. */
export function FoodForm({ food, initialName = "", onSaved, onClose }: {
  /** Da modificare; assente = nuovo. */
  food?: Food;
  initialName?: string;
  onSaved: (food: Food) => void;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(food?.name ?? initialName);
  const [category, setCategory] = useState(food?.category ?? "");
  const [group, setGroup] = useState(food?.swap_group ?? "");
  const [per100, setPer100] = useState<Nutrients>(food?.per_100 ?? {});
  const [portion, setPortion] = useState<number | null>(food?.portions[0]?.grams ?? null);
  const set = (key: keyof Nutrients) => (value: number | null) => setPer100((p) => ({ ...p, [key]: value ?? undefined }));

  const { mutate, isPending } = useMutation({
    mutationFn: async (values: FoodValues): Promise<Food> => {
      const id = await saveFood(food?.id ?? null, values);
      return {
        id, name: values.name, category: values.category, swap_group: values.swap_group, portions: values.portions, per_100: per100, own: true,
        key: normalizeName(values.name),
      };
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["foods"] });
      toast({ title: "Alimento salvato", description: saved.name });
      onSaved(saved);
    },
    onError: (e) => toast({ title: "Alimento non salvato", description: e.message, variant: "destructive" }),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    // Il modulo vive dentro l'editor: l'invio non deve arrivare oltre.
    e.stopPropagation();
    const micros: Nutrients = {};
    for (const key of Object.keys(MICROS) as MicroKey[]) if (per100[key] !== undefined) micros[key] = per100[key];
    const values: FoodValues = {
      name: name.trim(), category: category || null, swap_group: group || null,
      kcal: per100.kcal ?? NaN, protein_g: per100.protein_g ?? NaN, carbs_g: per100.carbs_g ?? NaN, fat_g: per100.fat_g ?? NaN,
      fiber_g: per100.fiber_g ?? null, micros, portions: portion === null ? [] : [{ label: "1 porzione", grams: portion }],
    };
    const problem =
      foodError(values) ??
      (Object.values(micros).some((n) => !(n >= 0)) ? "Vitamine e minerali devono essere numeri positivi." : null) ??
      (portion !== null && !(portion >= 1 && portion <= 5000) ? "La porzione deve pesare tra 1 e 5000 g." : null);
    if (problem) toast({ title: "Controlla i dati", description: problem, variant: "destructive" });
    else mutate(values);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto" data-own-undo onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{food ? "Modifica alimento" : "Nuovo alimento"}</DialogTitle>
          <DialogDescription>Lo vedi solo tu. Copia dall'etichetta i valori per 100 g.{food && " I piani già scritti tengono i valori di prima."}</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="space-y-4">
          <Field label="Nome" value={name} onChange={setName} maxLength={120} autoFocus />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {MACROS.map(([key, label, unit]) => <NumberField key={key} label={label} unit={unit} value={per100[key]} onChange={set(key)} />)}
            <NumberField label="Una porzione pesa" unit="g" value={portion} onChange={setPortion} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField label="Categoria nella spesa" value={category} onChange={setCategory} options={[["", "Altro"], ...FOOD_CATEGORIES.map((c): [string, string] => [c, c])]} />
            <SelectField label="Si sostituisce con" value={group} onChange={setGroup} options={[["", "Nessun gruppo"], ...SWAP_GROUPS.map((g): [string, string] => [g, g[0].toUpperCase() + g.slice(1)])]} />
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">Vitamine, minerali e altri valori</summary>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {(Object.keys(MICROS) as MicroKey[]).map((key) => (
                <NumberField key={key} label={MICROS[key][0]} unit={MICROS[key][1]} value={per100[key]} onChange={set(key)} />
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Lascia vuoto ciò che non conosci: il totale sarà segnato come parziale.</p>
          </details>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>Annulla</Button>
            <Button type="submit" disabled={isPending}>{isPending ? "Salvataggio..." : food || !initialName ? "Salva" : "Crea e usa"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
