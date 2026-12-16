import { Field } from "@/components/plans/PlanFields";
import { MACROS, type MacroForm } from "@/lib/macros";

export function MacroFields({ value, onChange }: { value: MacroForm; onChange: (patch: Partial<MacroForm>) => void }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {MACROS.map(([k, label]) => (
        <Field key={k} label={label} inputMode="decimal" value={value[k]} onChange={(v) => onChange({ [k]: v })} />
      ))}
    </div>
  );
}
