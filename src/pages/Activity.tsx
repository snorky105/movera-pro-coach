import { ActivityLog } from "@/components/ActivityLog";
import { PageHeader } from "@/components/PageHeader";
import { Page } from "@/components/Page";

export default function Activity() {
  return (
    <Page width="narrow">
      <PageHeader
        title="Attività"
        description="Le tue operazioni e quelle che ti riguardano, degli ultimi 12 mesi."
      />
      <ActivityLog />
    </Page>
  );
}
