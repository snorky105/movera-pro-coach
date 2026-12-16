import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { ROLE_HOME } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { CoachDashboard } from "./dashboards/CoachDashboard";
import { AthleteDashboard } from "./dashboards/AthleteDashboard";
import { NutritionistDashboard } from "./dashboards/NutritionistDashboard";

/** Dashboard dell'area corrente (montata sotto una rotta protetta per ruolo). */
export default function Dashboard() {
  const { fullName, user, activeRole } = useAuth();
  const greetingName =
    fullName ||
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split("@")[0] ||
    "";

  if (activeRole === "atleta") return <AthleteDashboard greetingName={greetingName} />;
  if (activeRole === "nutrizionista") return <NutritionistDashboard greetingName={greetingName} />;
  return <CoachDashboard greetingName={greetingName} />;
}

/**
 * Porta all'area del ruolo attivo. `page` mantiene validi i vecchi link senza
 * ruolo (es. /app/schede); se l'area non ha quella pagina si apre la sua home.
 */
export function RoleHomeRedirect({ page }: { page?: "atleti" | "schede" | "progressi" | "calendario" }) {
  const { activeRole } = useAuth();

  if (!activeRole) {
    return (
      <div className="p-6 md:p-10 max-w-xl mx-auto text-center space-y-4">
        <h1 className="font-display text-2xl font-semibold text-foreground">Nessuna area disponibile</h1>
        <p className="text-muted-foreground">
          Non risulta un ruolo attivo per il tuo account. Riprova; se il problema continua,
          contatta un amministratore.
        </p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Riprova
        </Button>
      </div>
    );
  }

  const home = ROLE_HOME[activeRole];
  const hasPage =
    page &&
    (activeRole === "coach" ||
      (activeRole === "nutrizionista" && page !== "schede") ||
      (activeRole === "atleta" && (page === "progressi" || page === "calendario")));
  return <Navigate to={hasPage ? `${home}/${page}` : home} replace />;
}
