import { PageHeader } from "@/components/PageHeader";
import { NutritionPlans } from "@/components/plans/NutritionPlans";
import { useAuth } from "@/hooks/useAuth";

export default function AthleteNutrition() {
  const { user } = useAuth();
  return (
    <div className="p-6 md:p-10 max-w-5xl mx-auto">
      <PageHeader
        title="Il mio piano alimentare"
        description="I pasti di oggi, la settimana e la lista della spesa."
      />
      {user && <NutritionPlans athleteId={user.id} />}
    </div>
  );
}
