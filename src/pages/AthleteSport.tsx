import { PageHeader } from "@/components/PageHeader";
import { SportPanel } from "@/components/sport/SportPanel";
import { useAuth } from "@/hooks/useAuth";
import { Page } from "@/components/Page";

export default function AthleteSport() {
  const { user } = useAuth();
  return (
    <Page>
      <PageHeader title="Il mio sport" description="Sedute, test, zone e timer dello sport che pratichi." />
      {user && <SportPanel athleteId={user.id} own canTest />}
    </Page>
  );
}
