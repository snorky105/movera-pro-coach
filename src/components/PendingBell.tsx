import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useLinkedAthletes } from "@/hooks/useLinkedAthletes";
import { ROLE_HOME } from "@/lib/roles";
import { athleteTeamKey, fetchAthleteTeam } from "@/pages/AthleteTeam";

/** Inviti o richieste che aspettano una risposta dall'utente, nel ruolo in uso. */
export function PendingBell() {
  const { user, activeRole } = useAuth();
  const linked = useLinkedAthletes();
  const team = useQuery({
    queryKey: athleteTeamKey(user?.id),
    queryFn: () => fetchAthleteTeam(user!.id),
    enabled: !!user && activeRole === "atleta",
  });
  if (!activeRole || activeRole === "admin") return null;

  const count =
    activeRole === "atleta"
      ? (team.data ?? []).filter((a) => a.status === "pending" && a.initiated_by === "professional").length
      : (linked.data?.requests ?? 0);
  const label = count ? `Da rispondere: ${count}` : "Nessuna richiesta in attesa";
  return (
    <Button variant="ghost" size="icon" className="relative h-9 w-9" asChild>
      <Link
        to={`${ROLE_HOME[activeRole]}/${activeRole === "atleta" ? "team" : "vetrina"}`}
        aria-label={label}
        title={label}
      >
        <Bell className="h-4 w-4" />
        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-accent text-accent-foreground text-[10px] leading-4 text-center">
            {count}
          </span>
        )}
      </Link>
    </Button>
  );
}
