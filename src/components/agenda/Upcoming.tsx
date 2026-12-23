import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { useToday } from "@/hooks/useToday";
import { CALENDAR_KEY, fetchAppointments } from "@/lib/agenda";
import { addDays, formatDate, toDay } from "@/lib/dates";
import { ROLE_HOME } from "@/lib/roles";

const MAX = 6;

/** Appuntamenti del professionista, da oggi ai prossimi 7 giorni. Per l'atleta c'è TodayCard. */
export function Upcoming() {
  const { user, activeRole } = useAuth();
  const today = useToday();
  const to = addDays(today, 6);
  const { data = [], error } = useQuery({
    queryKey: [...CALENDAR_KEY, "upcoming", user?.id, today],
    queryFn: async () => (await fetchAppointments("professional_id", user!.id, today, to)).filter((a) => !a.cancelled_at),
    enabled: !!user && !!activeRole,
  });
  if (error) return <p className="mb-6 text-sm text-destructive">Agenda non disponibile: {error.message}</p>;
  if (!data.length || !activeRole) return null;
  const base = `${ROLE_HOME[activeRole]}/calendario`;

  return (
    <section className="mb-6" aria-label="Prossimi 7 giorni">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-bold">Prossimi 7 giorni</h2>
        <Button size="sm" variant="link" className="h-auto p-0" asChild><Link to={base}>Calendario</Link></Button>
      </div>
      <Card className="divide-y divide-border/60 overflow-hidden">
        {data.slice(0, MAX).map((a) => {
          const day = toDay(new Date(a.starts_at));
          return (
            <Link key={a.id} to={`${base}?giorno=${day}`} className="flex gap-4 px-4 py-3 text-sm transition-base hover:bg-muted/40 sm:px-5">
              <span className="w-16 shrink-0">
                <span className="block font-semibold tabular-nums">{formatDate(a.starts_at, "HH:mm")}</span>
                <span className="block text-xs text-muted-foreground">{day === today ? "Oggi" : formatDate(day, "EEE d MMM")}</span>
              </span>
              <span className="min-w-0 break-words">
                <span className="block">{a.title}</span>
                <span className="block text-xs text-muted-foreground">{a.athlete?.full_name}</span>
              </span>
            </Link>
          );
        })}
      </Card>
      {data.length > MAX && <p className="mt-2 text-xs text-muted-foreground">Altri {data.length - MAX} nel calendario.</p>}
    </section>
  );
}
