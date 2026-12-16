import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Field, PlanFields } from "@/components/plans/PlanFields";
import { PlanEditorDialog } from "@/components/plans/PlanEditorDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { parseNumber, rangeError, toInput } from "@/lib/numbers";
import { headerError, headerOf, headerPayload, visibilityNote } from "@/lib/planForm";
import { DAY_LABELS, MEAL_LABELS, plansKey, saveNutritionPlan, type MealType, type NutritionPlan } from "@/lib/plans";

type MacroForm = { kcal: string; protein_g: string; carbs_g: string; fat_g: string };
type MealForm = MacroForm & {
  key: string;
  name: string;
  meal_type: MealType;
  /** "0" = ogni giorno, altrimenti 1-7. */
  day: string;
  description: string;
  /** Non modificabile qui, ma va riportato: salvando i pasti vengono ricreati. */
  notes: string | null;
};

const MACROS: [keyof MacroForm, string][] = [
  ["kcal", "Calorie"],
  ["protein_g", "Proteine (g)"],
  ["carbs_g", "Carboidrati (g)"],
  ["fat_g", "Grassi (g)"],
];

const macroForm = (
  kcal?: number | null,
  m?: { protein_g: number | null; carbs_g: number | null; fat_g: number | null },
): MacroForm => ({
  kcal: toInput(kcal),
  protein_g: toInput(m?.protein_g),
  carbs_g: toInput(m?.carbs_g),
  fat_g: toInput(m?.fat_g),
});

function parseMacros(form: MacroForm, label: string) {
  const values = {
    kcal: parseNumber(form.kcal),
    protein_g: parseNumber(form.protein_g),
    carbs_g: parseNumber(form.carbs_g),
    fat_g: parseNumber(form.fat_g),
  };
  const error = rangeError(
    MACROS.map(([k, name]) => [
      values[k],
      { label: `${label}, ${name.toLowerCase()}`, min: 0, max: k === "kcal" ? 20000 : 5000, integer: k === "kcal" },
    ]),
  );
  return { values, error };
}

export function NutritionPlanEditor({ athleteId, plan, onClose }: {
  athleteId: string;
  plan?: NutritionPlan;
  onClose: () => void;
}) {
  const [header, setHeader] = useState(() => headerOf(plan));
  const [targets, setTargets] = useState(() => macroForm(plan?.kcal_target, plan));
  const [meals, setMeals] = useState<MealForm[]>(
    () =>
      plan?.meals.map((m) => ({
        ...macroForm(m.kcal, m),
        key: m.id,
        name: m.name,
        meal_type: m.meal_type,
        day: String(m.day_of_week ?? 0),
        description: m.description ?? "",
        notes: m.notes,
      })) ?? [],
  );
  const patch = (key: string, p: Partial<MealForm>) =>
    setMeals((prev) => prev.map((m) => (m.key === key ? { ...m, ...p } : m)));

  const build = () => {
    const problem = headerError(header);
    if (problem) return { error: problem };
    const target = parseMacros(targets, "Target");
    if (target.error) return { error: target.error };
    const out = [];
    for (const m of meals) {
      const name = m.name.trim();
      if (!name) return { error: "Ogni pasto deve avere un nome." };
      const { values, error } = parseMacros(m, name);
      if (error) return { error };
      out.push({
        ...values,
        name,
        meal_type: m.meal_type,
        day_of_week: Number(m.day) || null,
        description: m.description.trim() || null,
        notes: m.notes,
      });
    }
    const { kcal, ...macros } = target.values;
    return { value: { id: plan?.id ?? null, ...headerPayload(header), kcal_target: kcal, ...macros, meals: out } };
  };

  return (
    <PlanEditorDialog
      title={plan ? "Modifica piano alimentare" : "Nuovo piano alimentare"}
      // Solo il professionista scrive piani alimentari.
      description={visibilityNote(false, plan?.status)}
      queryKey={plansKey("nutrition_plans", athleteId)}
      build={build}
      save={(value) => saveNutritionPlan(athleteId, value)}
      onClose={onClose}
    >
      <PlanFields value={header} onChange={setHeader} />
      <fieldset>
        <legend className="text-sm font-medium mb-3">Target giornalieri</legend>
        <MacroFields value={targets} onChange={(p) => setTargets((prev) => ({ ...prev, ...p }))} />
      </fieldset>
      {meals.map((m, i) => (
        <Card key={m.key} className="p-4 border-border/60 space-y-3">
          <div className="grid sm:grid-cols-[1fr_auto_auto_auto] gap-3 items-end">
            <Field label={`Pasto ${i + 1}`} value={m.name} onChange={(name) => patch(m.key, { name })} />
            <Select value={m.meal_type} onValueChange={(v) => patch(m.key, { meal_type: v as MealType })}>
              <SelectTrigger className="sm:w-[190px]" aria-label="Tipo di pasto"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(MEAL_LABELS).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={m.day} onValueChange={(day) => patch(m.key, { day })}>
              <SelectTrigger className="sm:w-[150px]" aria-label="Giorno"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Ogni giorno</SelectItem>
                {DAY_LABELS.map((label, d) => <SelectItem key={label} value={String(d + 1)}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Elimina pasto"
              onClick={() => setMeals((prev) => prev.filter((x) => x.key !== m.key))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
          <Textarea
            rows={2}
            aria-label="Alimenti e quantità"
            placeholder="Alimenti e quantità"
            value={m.description}
            onChange={(e) => patch(m.key, { description: e.target.value })}
          />
          <MacroFields value={m} onChange={(p) => patch(m.key, p)} />
        </Card>
      ))}
      <Button
        type="button"
        variant="outline"
        className="gap-1.5"
        onClick={() =>
          setMeals((prev) => [
            ...prev,
            { ...macroForm(), key: crypto.randomUUID(), name: "", meal_type: "other", day: "0", description: "", notes: null },
          ])
        }
      >
        <Plus className="h-4 w-4" /> Aggiungi pasto
      </Button>
    </PlanEditorDialog>
  );
}

function MacroFields({ value, onChange }: { value: MacroForm; onChange: (patch: Partial<MacroForm>) => void }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {MACROS.map(([k, label]) => (
        <Field key={k} label={label} inputMode="decimal" value={value[k]} onChange={(v) => onChange({ [k]: v })} />
      ))}
    </div>
  );
}
