import { useAuth } from "@/hooks/useAuth";
import { AthleteDashboard } from "./dashboards/AthleteDashboard";
import { ProfessionalDashboard } from "./dashboards/ProfessionalDashboard";

/** Dashboard dell'area corrente (montata sotto una rotta protetta per ruolo). */
export default function Dashboard() {
  const { fullName, user, activeRole } = useAuth();
  const greetingName =
    fullName ||
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split("@")[0] ||
    "";

  if (activeRole === "atleta") return <AthleteDashboard greetingName={greetingName} />;
  return <ProfessionalDashboard key={activeRole} greetingName={greetingName} />;
}
