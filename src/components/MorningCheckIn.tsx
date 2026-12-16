import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { useToday } from "@/hooks/useToday";
import { supabase } from "@/integrations/supabase/client";
import { checkInsKey } from "@/lib/checkins";
import { formatDate } from "@/lib/dates";
import { parseNumber, rangeError, toInput } from "@/lib/numbers";
import { unwrap } from "@/lib/query";

// Stessi limiti dei vincoli CHECK su check_ins.
const FIELDS = [
  { key: "weight_kg", label: "Peso al mattino (kg)", min: 20, max: 500 },
  { key: "sleep_hours", label: "Sonno (ore)", min: 0, max: 24 },
  { key: "sleep_quality", label: "Qualità sonno (1-10)", min: 1, max: 10, integer: true },
  { key: "energy_level", label: "Energia (1-10)", min: 1, max: 10, integer: true },
  { key: "soreness_level", label: "Fatica / DOMS (1-10)", min: 1, max: 10, integer: true },
  { key: "steps", label: "Passi", min: 0, max: 200000, integer: true },
] as const;
type FieldKey = (typeof FIELDS)[number]["key"];
type Values = Record<FieldKey, number | null>;

/** La riga di oggi se esiste, e la scelta di condivisione fatta l'ultima volta. */
async function fetchLatest(athleteId: string, today: string) {
  const [latest] = unwrap(
    await supabase
      .from("check_ins")
      .select("checkin_date, weight_kg, sleep_hours, sleep_quality, energy_level, soreness_level, steps, shared")
      .eq("athlete_id", athleteId)
      .lte("checkin_date", today)
      .order("checkin_date", { ascending: false })
      .limit(1),
  );
  return { row: latest?.checkin_date === today ? latest : null, shared: latest?.shared ?? true };
}

export function MorningCheckIn({ athleteId }: { athleteId: string }) {
  const today = useToday();
  const { data, isPending, error } = useQuery({
    queryKey: [...checkInsKey(athleteId), "morning", today],
    queryFn: () => fetchLatest(athleteId, today),
  });

  return (
    <Card className="p-6 shadow-soft border-border/60">
      <div className="flex items-center gap-2 mb-5">
        <Sun className="h-5 w-5 text-primary" />
        <h2 className="font-display text-xl font-semibold">Check-in Mattutino</h2>
        <span className="text-sm text-muted-foreground ml-auto">{formatDate(today)}</span>
      </div>
      {error ? (
        // Niente form: salvando senza conoscere la riga di oggi la si svuoterebbe.
        <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>
      ) : isPending ? (
        <Skeleton className="h-48" />
      ) : (
        <CheckInForm key={today} athleteId={athleteId} today={today} initial={data.row} initialShared={data.shared} />
      )}
    </Card>
  );
}

function CheckInForm({ athleteId, today, initial, initialShared }: {
  athleteId: string;
  today: string;
  initial: Values | null;
  initialShared: boolean;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(
    () => Object.fromEntries(FIELDS.map((f) => [f.key, toInput(initial?.[f.key])])) as Record<FieldKey, string>,
  );
  const [shared, setShared] = useState(initialShared);

  const save = useMutation({
    mutationFn: async (values: Values) =>
      unwrap(
        await supabase
          .from("check_ins")
          .upsert(
            { ...values, shared, athlete_id: athleteId, checkin_date: today },
            { onConflict: "athlete_id,checkin_date" },
          ),
      ),
    onSuccess: () => {
      toast({ title: "Check-in salvato" });
      queryClient.invalidateQueries({ queryKey: checkInsKey(athleteId) });
    },
    onError: (e) => toast({ title: "Check-in non salvato", description: e.message, variant: "destructive" }),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const values = Object.fromEntries(FIELDS.map((f) => [f.key, parseNumber(form[f.key])])) as Values;
    const problem = FIELDS.every((f) => values[f.key] === null)
      ? "Inserisci almeno un valore."
      : rangeError(FIELDS.map((f) => [values[f.key], f]));
    if (problem) {
      toast({ title: "Controlla i dati", description: problem, variant: "destructive" });
      return;
    }
    save.mutate(values);
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {FIELDS.map((f) => (
          <div key={f.key} className="space-y-1.5">
            <Label htmlFor={f.key} className="text-xs">{f.label}</Label>
            <Input
              id={f.key}
              inputMode={"integer" in f ? "numeric" : "decimal"}
              autoComplete="off"
              value={form[f.key]}
              onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
            />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 mt-5">
        <div className="flex items-center gap-3">
          <Switch id="shared" checked={shared} onCheckedChange={setShared} />
          <Label htmlFor="shared" className="font-normal">Condividi con il mio team</Label>
        </div>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Salvataggio..." : initial ? "Aggiorna check-in" : "Salva check-in"}
        </Button>
      </div>
    </form>
  );
}
