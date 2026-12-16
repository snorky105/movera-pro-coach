import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { addDays, formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

export type LaneEvent = { id: string; day: string; time: string; label: string; kind: "planned" | "appointment" };

/** I prossimi sette giorni dell'atleta, una corsia per giorno. */
export function WeekLanes({ today, events, calendar }: { today: string; events: LaneEvent[]; calendar: string }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  return (
    <section aria-label="Prossimi 7 giorni" className="mb-6 rounded-lg bg-primary text-primary-foreground overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 md:px-6 pt-5 pb-4">
        <h2 className="font-display text-xl font-bold">I tuoi prossimi 7 giorni</h2>
        <Button size="sm" className="bg-lane-yellow text-foreground hover:bg-white" asChild>
          <Link to={calendar}>{events.length ? "Apri il calendario" : "Programma i giorni"}</Link>
        </Button>
      </div>
      <ol>
        {days.map((day) => {
          const list = events.filter((e) => e.day === day);
          return (
            <li
              key={day}
              className={cn(
                "grid grid-cols-[4.5rem_1fr] md:grid-cols-[8rem_1fr] items-center gap-2 min-h-12 px-5 md:px-6 py-1.5 border-t-2 border-white/30 text-sm",
                day === today && "bg-black/15",
              )}
            >
              <span className={day === today ? "font-bold" : "font-medium"}>
                {day === today ? "Oggi" : <span className="inline-block first-letter:uppercase">{formatDate(day, "EEE d")}</span>}
              </span>
              {list.length ? (
                <span className="flex flex-wrap gap-1.5 min-w-0">
                  {list.map((e) => (
                    <Link
                      key={e.id}
                      to={`${calendar}?giorno=${e.day}`}
                      className={cn(
                        "rounded px-3 py-1.5 font-semibold text-foreground break-words min-w-0 hover:bg-white transition-colors",
                        e.kind === "planned" ? "bg-lane-yellow" : "bg-lane-pink",
                      )}
                    >
                      {[e.time, e.label].filter(Boolean).join(" ")}
                    </Link>
                  ))}
                </span>
              ) : (
                <span>Niente in programma</span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
