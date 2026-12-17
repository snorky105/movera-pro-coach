import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { billingKey, fetchBilling } from "@/lib/billing";

/** Abbonamento di chi è coach o nutrizionista. `waiting`: si attende l'avviso di Stripe dopo il pagamento. */
export function useBilling(waiting = false) {
  const { user, roles } = useAuth();
  const isPro = roles.includes("coach") || roles.includes("nutrizionista");
  const query = useQuery({
    queryKey: billingKey(user?.id),
    queryFn: fetchBilling,
    enabled: !!user && isPro,
    refetchInterval: (q) => (waiting && !q.state.data?.subscription && q.state.dataUpdateCount < 20 ? 2000 : false),
  });
  return { ...query, isPro };
}
