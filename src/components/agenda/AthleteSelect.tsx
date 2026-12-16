import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { LinkedAthlete } from "@/hooks/useLinkedAthletes";

/** Scelta obbligatoria dell'atleta dentro un modulo. */
export function AthleteSelect({ athletes, value, onChange }: {
  athletes: LinkedAthlete[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor="agenda-athlete" className="text-xs">Atleta</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id="agenda-athlete"><SelectValue placeholder="Scegli un atleta" /></SelectTrigger>
        <SelectContent>
          {athletes.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}
