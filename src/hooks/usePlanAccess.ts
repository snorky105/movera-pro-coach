import { useAuth } from "@/hooks/useAuth";
import { useFollowedBy } from "@/hooks/useFollowedBy";
import type { PlanOwner, PlanStatus, PlanTable } from "@/lib/plans";

type Plan = { owner: PlanOwner; status: PlanStatus };

/**
 * Chi guarda i piani di `athleteId` modifica solo i propri: il professionista
 * (`editable`) quelli dei professionisti, l'atleta le schede create da lui. I piani
 * alimentari li scrive solo il nutrizionista. Dei piani altrui si vedono gli attivi.
 * Le stesse regole sono imposte dalle policy RLS.
 */
export function usePlanAccess(table: PlanTable, athleteId: string, editable: boolean) {
  const { user } = useAuth();
  const own = user?.id === athleteId;
  const followed = useFollowedBy(table === "workout_plans" ? "coaching" : "nutrition", own);
  const canCreate = own ? table === "workout_plans" : editable;
  const canEdit = (p: Plan) => canCreate && (own ? p.owner === "athlete" : p.owner === "professional");
  return {
    own,
    canCreate,
    canEdit,
    /** Piano rimasto attivo dopo la fine della collaborazione. */
    canArchiveFormer: (p: Plan) => own && followed === false && p.owner === "professional" && p.status === "active",
    visible: <T extends Plan>(plans: T[]) => plans.filter((p) => canEdit(p) || p.status === "active"),
  };
}
