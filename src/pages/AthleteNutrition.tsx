import { AccessNotice } from "@/components/payments/AccessNotice";
import { BrandLine } from "@/components/BrandLine";
import { PageHeader } from "@/components/PageHeader";
import { NutritionPlans } from "@/components/plans/NutritionPlans";
import { useAuth } from "@/hooks/useAuth";
import { Page } from "@/components/Page";

export default function AthleteNutrition() {
  const { user } = useAuth();
  return (
    <Page width="narrow">
      <BrandLine type="nutrition" />
      <PageHeader
        title="Il mio piano alimentare"
        description="I pasti di oggi, la settimana e la lista della spesa."
      />
      <AccessNotice type="nutrition" />
      {user && <NutritionPlans athleteId={user.id} />}
    </Page>
  );
}
