import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { PlanHeader } from "@/lib/planForm";

export function Field({ label, value, onChange, className, error, ...input }: {
  label: string;
  /** Problema da mostrare sotto il campo. */
  error?: string;
  value: string;
  onChange: (value: string) => void;
} & Omit<React.ComponentProps<typeof Input>, "value" | "onChange">) {
  const errorId = useId();
  return (
    <div className={className}>
      <label className="block space-y-1.5">
        <span className="text-xs font-medium">{label}</span>
        <Input
          {...input}
          value={value}
          aria-invalid={!!error || undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      {error && <p id={errorId} className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}

/** `dates` spento per i modelli: le date si scelgono all'assegnazione. */
export function PlanFields({ value, onChange, dates = true, error }: {
  value: PlanHeader;
  onChange: (next: PlanHeader) => void;
  dates?: boolean;
  /** Messaggio di headerError, mostrato accanto al campo. */
  error?: string | null;
}) {
  const set = (patch: Partial<PlanHeader>) => onChange({ ...value, ...patch });
  const titleError = error && !value.title.trim() ? error : undefined;
  return (
    <div className="grid sm:grid-cols-3 gap-4">
      <Field className={dates ? "" : "sm:col-span-3"} label="Titolo" value={value.title} onChange={(title) => set({ title })} maxLength={120} error={titleError} />
      {dates && (
        <>
          <Field label="Inizio" type="date" value={value.start_date} onChange={(start_date) => set({ start_date })} />
          <Field label="Fine" type="date" value={value.end_date} onChange={(end_date) => set({ end_date })} error={titleError ? undefined : (error ?? undefined)} />
        </>
      )}
      <div className="sm:col-span-3 space-y-1.5">
        <Label htmlFor="plan-description" className="text-xs">Descrizione</Label>
        <Textarea
          id="plan-description"
          rows={2}
          value={value.description}
          onChange={(e) => set({ description: e.target.value })}
        />
      </div>
    </div>
  );
}
