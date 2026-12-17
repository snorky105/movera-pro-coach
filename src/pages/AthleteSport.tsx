import { PageHeader } from "@/components/PageHeader";
import { SportPanel } from "@/components/sport/SportPanel";
import { useAuth } from "@/hooks/useAuth";

export default function AthleteSport() {
  const { user } = useAuth();
  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader title="Il mio sport" description="Sedute, test, zone e timer dello sport che pratichi." />
      {user && <SportPanel athleteId={user.id} own canTest />}
    </div>
  );
}
