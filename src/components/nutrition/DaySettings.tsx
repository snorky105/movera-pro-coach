import { NumberField, SelectField } from "@/components/nutrition/fields";
import { useActivePlans } from "@/components/agenda/PlanSelect";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { DAY_KINDS, MICROS, type DayKind, type MicroKey, type PlanDay } from "@/lib/nutrition";
import { formatNumber } from "@/lib/numbers";
import { DAY_LABELS } from "@/lib/plans";

const TARGETS = [["kcal_target", "Calorie", "kcal"], ["protein_g", "Proteine", "g"], ["carbs_g", "Carboidrati", "g"], ["fat_g", "Grassi", "g"], ["fiber_g", "Fibre", "g"]] as const;

/** Nome, quando vale e obiettivi di una giornata. */
export function DaySettings({ day, athleteId, onChange, onWeekday }: {
  day: PlanDay;
  /** Assente per i modelli. */
  athleteId?: string;
  onChange: (patch: Partial<PlanDay>) => void;
  /** Un giorno della settimana ha una sola giornata: sceglierlo qui lo toglie alle altre. */
  onWeekday: (weekday: number) => void;
}) {
  const { plans } = useActivePlans(athleteId ?? "");
  const blocks = plans.flatMap((p) => p.blocks.map((b): [string, string] => [b.id, `${p.title}, ${b.title}`]));
  const linked = day.workout_block_id;
  const macros = [day.protein_g, day.carbs_g, day.fat_g];
  const fromMacros = macros.every((n) => n !== null && n >= 0) ? macros[0]! * 4 + macros[1]! * 4 + macros[2]! * 9 : null;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome della giornata" maxLength={80} value={day.name} onChange={(name) => onChange({ name })} />
        <SelectField
          label="Vale nei giorni di"
          value={day.kind}
          onChange={(v) => onChange({ kind: v as DayKind, ...(v !== "training" && { workout_block_id: null }) })}
          options={Object.entries(DAY_KINDS)}
        />
      </div>
      {day.kind === "training" && (blocks.length > 0 || linked) && (
        <SelectField
          label="Solo per un allenamento"
          value={linked ?? ""}
          onChange={(v) => onChange({ workout_block_id: v || null })}
          options={[
            ["", "Tutti gli allenamenti"], ...blocks,
            ...(linked && !blocks.some(([id]) => id === linked) ? [[linked, "Allenamento di una scheda non attiva"] as [string, string]] : []),
          ]}
        />
      )}
      <div role="group" aria-label="Giorni fissi della settimana">
        <p className="mb-1.5 text-xs font-medium">Giorni fissi (facoltativi, hanno la precedenza sul calendario)</p>
        <div className="flex flex-wrap gap-1.5">
          {DAY_LABELS.map((label, i) => {
            const on = day.weekdays.includes(i + 1);
            return (
              <Button key={label} type="button" size="sm" variant={on ? "default" : "outline"} aria-pressed={on} aria-label={label} onClick={() => onWeekday(i + 1)}>
                {label.slice(0, 3)}
              </Button>
            );
          })}
        </div>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Obiettivi della giornata</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {TARGETS.map(([key, label, unit]) => <NumberField key={key} label={label} unit={unit} value={day[key]} onChange={(v) => onChange({ [key]: v })} />)}
        </div>
        {fromMacros !== null && (
          <p className="mt-2 text-xs text-muted-foreground">
            Proteine, carboidrati e grassi danno {formatNumber(fromMacros, 0)} kcal.{" "}
            {Math.round(fromMacros) !== day.kcal_target && (
              <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => onChange({ kcal_target: Math.round(fromMacros) })}>
                Usa questo valore
              </button>
            )}
          </p>
        )}
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-muted-foreground">Obiettivi di vitamine e minerali</summary>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(Object.keys(MICROS) as MicroKey[]).map((key) => (
              <NumberField
                key={key} label={MICROS[key][0]} unit={MICROS[key][1]} value={day.micro_targets[key]}
                onChange={(v) => onChange({ micro_targets: { ...day.micro_targets, [key]: v ?? undefined } })}
              />
            ))}
          </div>
        </details>
      </fieldset>
    </div>
  );
}
