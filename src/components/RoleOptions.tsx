import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { SIGNUP_ROLES, type SignupRole } from "@/lib/roles";

/** Scelta del ruolo: nessuno è preselezionato, perché dopo può cambiarlo solo un amministratore. */
export function RoleOptions({ value, onChange }: { value: SignupRole | ""; onChange: (role: SignupRole) => void }) {
  return (
    <RadioGroup value={value} onValueChange={(v) => onChange(v as SignupRole)} aria-label="Ruolo" className="gap-3">
      {SIGNUP_ROLES.map((r) => (
        <Label
          key={r.value}
          htmlFor={`role-${r.value}`}
          className="flex cursor-pointer items-start gap-3 rounded-lg border border-input p-4 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary-soft"
        >
          <RadioGroupItem id={`role-${r.value}`} value={r.value} className="mt-0.5" />
          <span className="space-y-1">
            <span className="block font-medium text-foreground">{r.label}</span>
            <span className="block text-sm font-normal text-muted-foreground">{r.hint}</span>
          </span>
        </Label>
      ))}
    </RadioGroup>
  );
}
