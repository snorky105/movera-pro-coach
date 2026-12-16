import { FoodDiary } from "@/components/FoodDiary";
import { PageHeader } from "@/components/PageHeader";
import { useAuth } from "@/hooks/useAuth";

export default function AthleteDiary() {
  const { user } = useAuth();
  return (
    <div className="p-6 md:p-10 max-w-3xl mx-auto">
      <PageHeader
        eyebrow="Nutrizione"
        title="Diario alimentare"
        description="Annota cosa mangi ogni giorno. Lo leggono anche il coach e il nutrizionista che ti seguono."
      />
      {user && <FoodDiary athleteId={user.id} editable />}
    </div>
  );
}
