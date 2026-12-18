import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { parseNumber } from "@/lib/numbers";
import { cn } from "@/lib/utils";

type NumberProps = {
  label: string;
  value: number | null | undefined;
  onChange: (value: number | null) => void;
  /** Etichetta solo per i lettori di schermo. */
  compact?: boolean;
  unit?: string;
  invalid?: boolean;
  className?: string;
};

/** Numero con virgola o punto. Il testo resta com'è mentre si scrive, es. "12,". */
export function NumberField({ label, value, onChange, compact, unit, invalid, className }: NumberProps) {
  const [text, setText] = useState("");
  const current = value ?? null;
  // Se il valore è cambiato altrove, come con Annulla, vale quello.
  const shown = Object.is(parseNumber(text), current) ? text : current === null || Number.isNaN(current) ? "" : String(current).replace(".", ",");
  return (
    <label className={cn("block", !compact && "space-y-1.5", className)}>
      {!compact && <span className="text-xs font-medium">{label}{unit && ` (${unit})`}</span>}
      <span className="relative block">
        <Input
          aria-label={compact ? label : undefined}
          inputMode="decimal"
          autoComplete="off"
          className={cn("tabular-nums aria-[invalid=true]:border-destructive", compact && "h-9", compact && unit && "pr-7")}
          aria-invalid={invalid || Number.isNaN(current) || undefined}
          value={shown}
          onChange={(e) => {
            setText(e.target.value);
            onChange(parseNumber(e.target.value));
          }}
        />
        {compact && unit && <span aria-hidden className="pointer-events-none absolute right-2.5 top-2 text-sm text-muted-foreground">{unit}</span>}
      </span>
    </label>
  );
}

export function SelectField({ label, value, onChange, options, className }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: [value: string, label: string][];
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="text-xs font-medium">{label}</label>
      <select
        id={id}
        className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </div>
  );
}
