import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { useLinkedAthletes } from "@/hooks/useLinkedAthletes";
import { useToday } from "@/hooks/useToday";
import { fetchEvents, monthGrid, shiftMonth, type CalendarEvent, type EventKind } from "@/lib/calendar";
import { formatDate } from "@/lib/dates";
import { ROLE_HOME } from "@/lib/roles";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
const KINDS: Record<EventKind, { label: string; dot: string }> = {
  workout: { label: "Allenamenti svolti", dot: "bg-primary" },
  "check-in": { label: "Check-in", dot: "bg-accent" },
  measure: { label: "Misure", dot: "bg-sky-400" },
  plan: { label: "Inizio e fine piani", dot: "bg-foreground" },
};
const MAX_IN_CELL = 2;

/** L'atleta vede i propri eventi, il professionista quelli degli atleti collegati. */
export default function Calendario() {
  const { user, activeRole } = useAuth();
  const today = useToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const isAthlete = activeRole === "atleta";
  const linked = useLinkedAthletes();
  const athletes = linked.data?.athletes ?? [];
  const ids = isAthlete ? (user ? [user.id] : []) : athletes.map((a) => a.id);

  const days = monthGrid(month);
  const events = useQuery({
    queryKey: ["calendar", month, ids],
    queryFn: () => fetchEvents(ids, days[0], days[days.length - 1]),
    enabled: ids.length > 0,
  });
  const error = linked.error ?? events.error;
  const on = (day: string) => events.data?.filter((e) => e.day === day) ?? [];
  const describe = (e: CalendarEvent) =>
    isAthlete ? e.label : `${athletes.find((a) => a.id === e.athleteId)?.name ?? "Atleta"}: ${e.label}`;

  const goTo = (next: string) => {
    setMonth(next);
    setSelected(next === today.slice(0, 7) ? today : `${next}-01`);
  };

  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader
        eyebrow="Agenda"
        title="Calendario"
        description={
          isAthlete
            ? "I tuoi check-in, allenamenti e misure, con le date dei tuoi piani."
            : "Check-in, allenamenti e misure condivisi dai tuoi atleti, con le date dei loro piani."
        }
      />
      {error && <p className="text-sm text-destructive mb-4">Errore caricamento: {error.message}</p>}
      {!isAthlete && linked.data && athletes.length === 0 && (
        <p className="text-sm text-muted-foreground mb-4">Non hai ancora atleti collegati: il calendario è vuoto.</p>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-6 items-start">
        <Card className="border-border/60 overflow-hidden">
          <div className="p-4 flex items-center gap-2 border-b border-border">
            <Button variant="outline" size="icon" className="h-9 w-9" aria-label="Mese precedente" onClick={() => goTo(shiftMonth(month, -1))}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" className="h-9 w-9" aria-label="Mese successivo" onClick={() => goTo(shiftMonth(month, 1))}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <h2 className="font-display text-xl font-semibold capitalize ml-2" aria-live="polite">
              {formatDate(`${month}-01`, "MMMM yyyy")}
            </h2>
            <Button variant="outline" size="sm" className="ml-auto" onClick={() => goTo(today.slice(0, 7))}>Oggi</Button>
          </div>
          <div className="grid grid-cols-7">
            {WEEKDAYS.map((d) => (
              <div key={d} className="py-2 text-center text-xs text-muted-foreground border-b border-border">{d}</div>
            ))}
            {days.map((day) => {
              const list = on(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelected(day)}
                  aria-pressed={day === selected}
                  aria-label={`${formatDate(day, "d MMMM")}, ${list.length === 1 ? "1 evento" : `${list.length} eventi`}`}
                  className={cn(
                    "min-h-16 md:min-h-28 min-w-0 p-1.5 md:p-2 flex flex-col gap-1 text-left align-top border-b border-r border-border/60 hover:bg-muted/30 transition-base",
                    day.slice(0, 7) !== month && "opacity-40",
                    day === selected && "bg-muted/50 ring-1 ring-inset ring-primary",
                  )}
                >
                  <span className={cn("text-sm tabular-nums", day === today && "font-semibold text-primary")}>
                    {Number(day.slice(8))}
                  </span>
                  <span className="flex md:hidden flex-wrap gap-1">
                    {list.slice(0, 4).map((e, i) => <Dot key={i} kind={e.kind} />)}
                  </span>
                  {list.slice(0, MAX_IN_CELL).map((e, i) => (
                    <span key={i} className="hidden md:flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
                      <Dot kind={e.kind} />
                      <span className="truncate">{describe(e)}</span>
                    </span>
                  ))}
                  {list.length > MAX_IN_CELL && (
                    <span className="hidden md:block text-xs text-muted-foreground">altri {list.length - MAX_IN_CELL}</span>
                  )}
                </button>
              );
            })}
          </div>
        </Card>

        <Card className="p-5 border-border/60" role="region" aria-label="Eventi del giorno">
          <h2 className="font-display text-lg font-semibold mb-3">{formatDate(selected, "d MMMM yyyy")}</h2>
          {events.isFetching && !events.data ? (
            <p className="text-sm text-muted-foreground">Caricamento...</p>
          ) : on(selected).length === 0 ? (
            <p className="text-sm text-muted-foreground">Nessun evento.</p>
          ) : (
            <ul className="space-y-2.5">
              {on(selected).map((e) => (
                <li key={`${e.athleteId}-${e.label}`} className="flex items-start gap-2.5 text-sm">
                  <span className="pt-1.5"><Dot kind={e.kind} /></span>
                  {isAthlete ? (
                    describe(e)
                  ) : (
                    <Link
                      className="hover:underline"
                      to={`${ROLE_HOME[activeRole === "nutrizionista" ? "nutrizionista" : "coach"]}/atleti/${e.athleteId}`}
                    >
                      {describe(e)}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
          <ul className="mt-6 pt-4 border-t border-border/60 space-y-1.5 text-xs text-muted-foreground">
            {Object.entries(KINDS).map(([kind, k]) => (
              <li key={kind} className="flex items-center gap-2"><Dot kind={kind as EventKind} /> {k.label}</li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function Dot({ kind }: { kind: EventKind }) {
  return <span className={cn("block h-2 w-2 rounded-full shrink-0", KINDS[kind].dot)} />;
}
