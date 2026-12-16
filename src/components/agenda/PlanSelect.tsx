import { useQuery } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fetchWorkoutPlans, plansKey } from "@/lib/plans";

/** Schede attive dell'atleta: solo queste si possono mettere in calendario. */
export function useActivePlans(athleteId: string) {
  const query = useQuery({
    queryKey: plansKey("workout_plans", athleteId),
    queryFn: () => fetchWorkoutPlans(athleteId),
    enabled: !!athleteId,
  });
  return { ...query, plans: query.data?.filter((p) => p.status === "active") ?? [] };
}

export function PlanSelect({ query, value, onChange, own }: {
  query: ReturnType<typeof useActivePlans>;
  value: string;
  onChange: (id: string) => void;
  own: boolean;
}) {
  if (query.error) return <p className="text-sm text-destructive">Errore caricamento schede: {query.error.message}</p>;
  if (query.data && !query.plans.length)
    return (
      <p className="text-sm text-muted-foreground">
        {own ? "Non hai una scheda attiva. Creane una e attivala da Le mie schede." : "Questo atleta non ha una scheda attiva."}
      </p>
    );
  return (
    <div className="space-y-1.5">
      <Label htmlFor="agenda-plan" className="text-xs">Scheda</Label>
      <Select value={value} onValueChange={onChange} disabled={!query.plans.length}>
        <SelectTrigger id="agenda-plan"><SelectValue placeholder="Scegli una scheda" /></SelectTrigger>
        <SelectContent>
          {query.plans.map((p) => <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}
