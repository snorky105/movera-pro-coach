import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { areaRoles, ROLE_HOME, ROLE_LABELS, type AreaRole } from "@/lib/roles";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/** Visibile solo a chi ha almeno due ruoli con un'area dedicata. */
export default function RoleSwitcher() {
  const { roles, activeRole } = useAuth();
  const navigate = useNavigate();
  const available = areaRoles(roles);

  if (available.length < 2 || !activeRole) return null;

  return (
    // Basta navigare: è ProtectedRoute ad attivare e salvare il ruolo dell'area.
    <Select value={activeRole} onValueChange={(r) => navigate(ROLE_HOME[r as AreaRole])}>
      <SelectTrigger className="h-9 w-[150px]" aria-label="Cambia ruolo attivo">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {available.map((r) => (
          <SelectItem key={r} value={r}>
            {ROLE_LABELS[r]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
