import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useBilling } from "@/hooks/useBilling";
import { daysLeft } from "@/lib/billing";

/** Avviso in cima all'area di coach e nutrizionisti: prova in scadenza, scaduta o pagamento fallito. */
export function BillingBanner() {
  const { activeRole } = useAuth();
  const { pathname } = useLocation();
  const { data } = useBilling();
  if (!data || pathname === "/app/abbonamento" || (activeRole !== "coach" && activeRole !== "nutrizionista")) return null;

  const days = daysLeft(data.trial_ends_at);
  const text =
    data.source === "expired"
      ? "Sei in sola lettura: per modificare schede e piani e aggiungere atleti serve un abbonamento."
      : data.source === "subscription" && data.subscription?.status === "past_due"
        ? "L'ultimo pagamento non è riuscito: aggiorna la carta per non perdere l'accesso."
        : data.source === "trial" && days <= 7
          ? days <= 1 ? "La prova gratuita finisce entro domani." : `La prova gratuita finisce tra ${days} giorni.`
          : null;
  if (!text) return null;

  return (
    <div role="status" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-lane-yellow px-6 py-2 text-sm text-foreground">
      {text}
      <Link to="/app/abbonamento" className="font-semibold underline underline-offset-4">Vai all'abbonamento</Link>
    </div>
  );
}
