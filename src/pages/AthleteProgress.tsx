import { MetricsPanel } from "@/components/MetricsPanel";
import { PageHeader } from "@/components/PageHeader";
import { useAuth } from "@/hooks/useAuth";

export default function AthleteProgress() {
  const { user } = useAuth();
  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader eyebrow="Progressi" title="Progressi e misure" description="Peso, check-in e foto nel tempo." />
      {user && <MetricsPanel athleteId={user.id} own />}
    </div>
  );
}
