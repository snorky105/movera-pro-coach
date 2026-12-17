import { useEffect } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import type { AreaRole } from "@/lib/roles";
import ChooseRole from "@/pages/ChooseRole";
import HealthConsent from "@/pages/HealthConsent";
import { Loader2 } from "lucide-react";

type Props = {
  children: React.ReactNode;
  /** Ruolo richiesto. Se omesso basta essere autenticati. */
  role?: AreaRole;
};

/**
 * Protegge solo l'interfaccia: l'accesso ai dati è garantito dalle policy RLS.
 * L'URL decide il ruolo attivo: entrando nell'area di un ruolo che l'utente
 * possiede, quel ruolo diventa attivo (anche da link diretto o tasto indietro).
 */
export default function ProtectedRoute({ children, role }: Props) {
  const { user, loading, roleLoading, needsRoleChoice, healthConsentAt, roles, activeRole, setActiveRole } = useAuth();
  const location = useLocation();

  const allowed = !role || roles.includes(role);
  const needsSync = !!role && allowed && activeRole !== role;

  useEffect(() => {
    if (needsSync) setActiveRole(role);
  }, [needsSync, role, setActiveRole]);

  if (!loading && !user) {
    return <Navigate to="/auth" state={{ from: location.pathname }} replace />;
  }

  if (loading || roleLoading || needsSync) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (needsRoleChoice) return <ChooseRole />;

  // /app reindirizza all'area del ruolo attivo.
  if (!allowed) return <Navigate to="/app" replace />;

  if (role === "atleta" && !healthConsentAt) return <HealthConsent />;

  return <>{children}</>;
}
