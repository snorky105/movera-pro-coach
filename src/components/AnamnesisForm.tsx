import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/dates";
import { unwrap } from "@/lib/query";
import { LoadError } from "@/components/LoadError";

const FIELDS = [
  ["allergies", "Allergie"],
  ["intolerances", "Intolleranze"],
  ["food_preferences", "Preferenze alimentari"],
  ["medical_conditions", "Condizioni mediche"],
  ["medications", "Farmaci"],
  ["supplements", "Integratori"],
  ["notes", "Note"],
] as const;
type Values = Record<(typeof FIELDS)[number][0], string | null>;

async function fetchAnamnesis(athleteId: string) {
  const [latest] = unwrap(
    await supabase
      .from("nutrition_anamnesis")
      .select("id, updated_at, allergies, intolerances, food_preferences, medical_conditions, medications, supplements, notes")
      .eq("athlete_id", athleteId)
      .order("recorded_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1),
  );
  return latest ?? null;
}
type Anamnesis = Awaited<ReturnType<typeof fetchAnamnesis>>;

export function AnamnesisForm({ athleteId }: { athleteId: string }) {
  const { data, isPending, error } = useQuery({
    queryKey: ["anamnesis", athleteId],
    queryFn: () => fetchAnamnesis(athleteId),
  });
  return (
    <Card className="p-4 sm:p-6">
      <h2 className="font-display text-xl font-bold">Anamnesi</h2>
      <p className="text-sm text-muted-foreground mt-0.5 mb-5">
        {data ? `Aggiornata il ${formatDate(data.updated_at)}. ` : ""}La compili tu e il coach non può vederla. Le risposte dell'atleta sono in Questionari.
      </p>
      {error ? (
        <LoadError error={error} />
      ) : isPending ? (
        <Skeleton className="h-60" />
      ) : (
        <Form key={data?.id ?? "new"} athleteId={athleteId} initial={data} />
      )}
    </Card>
  );
}

function Form({ athleteId, initial }: { athleteId: string; initial: Anamnesis }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Record<string, string>>(() =>
    Object.fromEntries(FIELDS.map(([k]) => [k, initial?.[k] ?? ""])),
  );
  const save = useMutation({
    mutationFn: async () => {
      const values = Object.fromEntries(FIELDS.map(([k]) => [k, form[k].trim() || null])) as Values;
      const table = supabase.from("nutrition_anamnesis");
      const rows = unwrap(
        initial
          ? await table.update(values).eq("id", initial.id).select("id")
          : await table.insert({ ...values, athlete_id: athleteId }).select("id"),
      );
      if (!rows.length) throw new Error("Anamnesi non modificabile.");
    },
    onSuccess: () => toast({ title: "Anamnesi salvata" }),
    onError: (e) => toast({ title: "Anamnesi non salvata", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["anamnesis", athleteId] }),
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <div className="grid md:grid-cols-2 gap-4">
        {FIELDS.map(([k, label]) => (
          <div key={k} className="space-y-1.5">
            <Label htmlFor={`anamnesis-${k}`}>{label}</Label>
            <Textarea
              id={`anamnesis-${k}`}
              rows={2}
              value={form[k]}
              onChange={(e) => setForm((prev) => ({ ...prev, [k]: e.target.value }))}
            />
          </div>
        ))}
      </div>
      <Button type="submit" className="mt-5" disabled={save.isPending}>
        {save.isPending ? "Salvataggio..." : "Salva anamnesi"}
      </Button>
    </form>
  );
}
