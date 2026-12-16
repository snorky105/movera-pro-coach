import { PageHeader } from "@/components/PageHeader";
import { NutritionPlans } from "@/components/plans/NutritionPlans";
import { useAuth } from "@/hooks/useAuth";

export default function AthleteNutrition() {
  const { user } = useAuth();
  return (
    <div className="p-6 md:p-10 max-w-5xl mx-auto">
      <PageHeader
        eyebrow="Nutrizione"
        title="Il mio piano alimentare"
        description="Macro e pasti: creali tu o segui il piano del tuo nutrizionista."
      />
      {user && <NutritionPlans athleteId={user.id} />}
    </div>
  );
}
