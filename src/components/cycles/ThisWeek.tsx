import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { CyclePanel, weekText } from "@/components/cycles/CyclePanel";
import { useToday } from "@/hooks/useToday";
import { cyclesKey, fetchCycles, weekAt, weeksOf } from "@/lib/cycles";

/** Per l'atleta: a che punto è del programma, e il programma intero a richiesta. */
export function ThisWeek({ athleteId }: { athleteId: string }) {
  const today = useToday();
  const { data } = useQuery({ queryKey: cyclesKey(athleteId), queryFn: () => fetchCycles(athleteId) });
  const now = data && weekAt(data, today);
  if (!now) return null;
  return (
    <details className="group mb-5">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-md bg-primary-soft px-4 py-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{now.meso.title}, settimana {now.inMeso} di {now.meso.weeks.length}</span>
          <span className="block">
            {weekText(now)}. {now.cycle.title}: settimana {now.number} di {weeksOf(now.cycle).length}.
          </span>
          {now.meso.note && <span className="mt-1 block">{now.meso.note}</span>}
        </span>
        <span className="sr-only">Apri il programma</span>
        <ChevronDown aria-hidden className="h-4 w-4 shrink-0 transition-transform duration-200 ease-out group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="mt-3"><CyclePanel athleteId={athleteId} /></div>
    </details>
  );
}
