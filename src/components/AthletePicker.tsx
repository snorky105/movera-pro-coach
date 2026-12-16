import { useSearchParams } from "react-router-dom";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { LinkedAthlete } from "@/hooks/useLinkedAthletes";

const PARAM = "atleta";
const ALL = "tutti";

/** Atleta scelto, tenuto nell'URL: il link si può riaprire e il tasto indietro funziona. */
export function useSelectedAthlete(athletes: LinkedAthlete[]) {
  const [params, setParams] = useSearchParams();
  const selected = athletes.find((a) => a.id === params.get(PARAM)) ?? null;
  const select = (id: string | null) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (id) next.set(PARAM, id);
    else next.delete(PARAM);
    return next;
  });
  return [selected, select] as const;
}

export function AthletePicker({ athletes, selected, onSelect }: {
  athletes: LinkedAthlete[];
  selected: LinkedAthlete | null;
  onSelect: (id: string | null) => void;
}) {
  return (
    <Select value={selected?.id ?? ALL} onValueChange={(v) => onSelect(v === ALL ? null : v)}>
      <SelectTrigger className="w-[240px]" aria-label="Atleta"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>Tutti gli atleti</SelectItem>
        {athletes.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
