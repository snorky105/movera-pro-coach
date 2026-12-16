import { ActivityLog } from "@/components/ActivityLog";
import { PageHeader } from "@/components/PageHeader";

export default function Activity() {
  return (
    <div className="p-6 md:p-10 max-w-4xl mx-auto">
      <PageHeader
        eyebrow="Registro"
        title="Attività"
        description="Le tue operazioni e quelle che ti riguardano, degli ultimi 12 mesi."
      />
      <ActivityLog />
    </div>
  );
}
