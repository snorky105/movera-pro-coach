import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { useToday } from "@/hooks/useToday";
import { CALENDAR_KEY, fetchAppointments, fetchPlanned, isCurrent, plannedTitle } from "@/lib/agenda";
import { addDays, formatDate, toDay } from "@/lib/dates";
import { ROLE_HOME } from "@/lib/roles";

const MAX = 6;

/** Allenamenti (solo atleta) e appuntamenti da oggi ai prossimi 7 giorni. Vuoto: non occupa spazio. */
export function Upcoming() {
  const { user, activeRole } = useAuth();
  const today = useToday();
  const isAthlete = activeRole === "atleta";
  const to = addDays(today, 6);
  const { data = [], error } = useQuery({
    queryKey: [...CALENDAR_KEY, "upcoming", user?.id, isAthlete, today],
    queryFn: async () => {
      const [planned, appointments] = await Promise.all([
        isAthlete ? fetchPlanned([user!.id], today, to) : [],
        fetchAppointments(isAthlete ? "athlete_id" : "professional_id", user!.id, today, to),
      ]);
      return [
        ...planned.filter((p) => isCurrent(p, today)).map((p) => ({ id: p.id, day: p.day, time: "", label: plannedTitle(p) })),
        ...appointments
          .filter((a) => !a.cancelled_at)
          .map((a) => ({
            id: a.id,
            day: toDay(new Date(a.starts_at)),
            time: formatDate(a.starts_at, "HH:mm"),
            label: [a.title, (isAthlete ? a.professional : a.athlete)?.full_name].filter(Boolean).join(", con "),
          })),
      ].sort((a, b) => `${a.day}${a.time}`.localeCompare(`${b.day}${b.time}`));
    },
    enabled: !!user && !!activeRole,
  });
  if (error) return <p className="text-sm text-destructive mb-6">Agenda non disponibile: {error.message}</p>;
  if (!data.length || !activeRole) return null;
  const base = `${ROLE_HOME[activeRole]}/calendario`;

  return (
    <Card className="p-6 mb-6 border-border/60" role="region" aria-label="Prossimi 7 giorni">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="font-display text-lg font-semibold">Prossimi 7 giorni</h2>
        <Button size="sm" variant="outline" asChild><Link to={base}>Calendario</Link></Button>
      </div>
      <ul className="divide-y divide-border/60">
        {data.slice(0, MAX).map((e) => (
          <li key={e.id}>
            <Link to={`${base}?giorno=${e.day}`} className="flex gap-4 py-2.5 text-sm hover:underline">
              <span className="w-28 shrink-0 text-muted-foreground">
                {e.day === today ? "Oggi" : formatDate(e.day, "EEE d MMM")}{e.time && `, ${e.time}`}
              </span>
              <span className="min-w-0 break-words">{e.label}</span>
            </Link>
          </li>
        ))}
      </ul>
      {data.length > MAX && <p className="text-xs text-muted-foreground mt-2">Altri {data.length - MAX} nel calendario.</p>}
    </Card>
  );
}
