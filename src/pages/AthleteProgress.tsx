import { MetricsPanel } from "@/components/MetricsPanel";
import { PageHeader } from "@/components/PageHeader";
import { useAuth } from "@/hooks/useAuth";
import { Page } from "@/components/Page";

export default function AthleteProgress() {
  const { user } = useAuth();
  return (
    <Page>
      <PageHeader title="Progressi e misure" description="Peso, check-in e foto nel tempo." />
      {user && <MetricsPanel athleteId={user.id} own />}
    </Page>
  );
}
