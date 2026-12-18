import { useMemo, useState } from "react";
import { PlanDayView } from "@/components/nutrition/PlanDayView";
import { ShoppingList } from "@/components/nutrition/ShoppingList";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePlanDays } from "@/hooks/usePlanDays";
import { useToday } from "@/hooks/useToday";
import { addDays, formatDate } from "@/lib/dates";
import { weekOf } from "@/lib/dayType";
import type { PlanDay } from "@/lib/nutrition";

/** Il piano attivo come lo usa l'atleta: la giornata di oggi, il resto della settimana e la spesa. Solo lettura. */
export function AthletePlan({ athleteId, days }: { athleteId: string; days: PlanDay[] }) {
  const today = useToday();
  const [next, setNext] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const dates = useMemo(() => weekOf(next ? addDays(today, 7) : today), [today, next]);
  const { resolved, isPending, error } = usePlanDays(athleteId, days, dates);
  const shown = resolved.find((r) => r.date === picked) ?? resolved.find((r) => r.date === today) ?? resolved[0];

  return (
    <div className="space-y-5">
      <div role="group" aria-label="Settimana" className="flex gap-1.5">
        {[false, true].map((n) => (
          <Button
            key={String(n)}
            size="sm"
            variant={next === n ? "secondary" : "ghost"}
            aria-pressed={next === n}
            onClick={() => {
              setNext(n);
              setPicked(null);
            }}
          >
            {n ? "Prossima settimana" : "Questa settimana"}
          </Button>
        ))}
      </div>
      {error && <p className="text-sm text-destructive">Allenamenti non caricati: i giorni di allenamento possono non essere giusti.</p>}
      {isPending || !shown ? (
        <Skeleton className="h-60" />
      ) : (
        <Tabs defaultValue="piano">
          <TabsList>
            <TabsTrigger value="piano">Cosa mangio</TabsTrigger>
            <TabsTrigger value="spesa">Spesa</TabsTrigger>
          </TabsList>
          <TabsContent value="piano" className="space-y-5 pt-3">
            <div role="group" aria-label="Giorno" className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {resolved.map(({ date, trains }) => {
                const on = date === shown.date;
                return (
                  <Button
                    key={date}
                    variant={on ? "default" : "outline"}
                    aria-pressed={on}
                    aria-label={`${date === today ? "Oggi, " : ""}${formatDate(date, "EEEE d MMMM")}${trains ? ", allenamento" : ""}`}
                    className="h-auto min-w-0 flex-col gap-0 px-0 py-2"
                    onClick={() => setPicked(date)}
                  >
                    <span className="text-xs font-normal">{date === today ? "Oggi" : formatDate(date, "EEE")}</span>
                    <span className="tabular-nums">{formatDate(date, "d")}</span>
                    <span aria-hidden className={`mt-1 h-1.5 w-1.5 rounded-full ${trains ? "bg-warning" : "bg-transparent"}`} />
                  </Button>
                );
              })}
            </div>
            {resolved.some((r) => r.trains) && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-warning" /> Giorni con un allenamento in calendario
              </p>
            )}
            {shown.match && <PlanDayView day={shown.match.day} />}
          </TabsContent>
          <TabsContent value="spesa" className="pt-3">
            <ShoppingList athleteId={athleteId} monday={dates[0]} days={resolved.filter((r) => r.date >= today)} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
