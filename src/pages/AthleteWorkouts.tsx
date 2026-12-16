import { PageHeader } from "@/components/PageHeader";
import { WorkoutPlans } from "@/components/plans/WorkoutPlans";
import { useAuth } from "@/hooks/useAuth";

export default function AthleteWorkouts() {
  const { user } = useAuth();
  return (
    <div className="p-6 md:p-10 max-w-5xl mx-auto">
      <PageHeader
        eyebrow="Allenamento"
        title="Le mie schede"
        description="Crea le tue schede o segui quelle del coach, e registra carichi e ripetizioni di oggi."
      />
      {user && <WorkoutPlans athleteId={user.id} />}
    </div>
  );
}
