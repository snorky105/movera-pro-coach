import { AccessNotice } from "@/components/payments/AccessNotice";
import { BrandLine } from "@/components/BrandLine";
import { ThisWeek } from "@/components/cycles/ThisWeek";
import { PageHeader } from "@/components/PageHeader";
import { WorkoutPlans } from "@/components/plans/WorkoutPlans";
import { useAuth } from "@/hooks/useAuth";
import { Page } from "@/components/Page";

export default function AthleteWorkouts() {
  const { user } = useAuth();
  return (
    <Page width="narrow">
      <BrandLine type="coaching" />
      <PageHeader title="Le mie schede" />
      <AccessNotice type="coaching" />
      {user && <ThisWeek athleteId={user.id} />}
      {user && <WorkoutPlans athleteId={user.id} />}
    </Page>
  );
}
