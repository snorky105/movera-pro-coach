import { FoodDiary } from "@/components/FoodDiary";
import { PageHeader } from "@/components/PageHeader";
import { useAuth } from "@/hooks/useAuth";
import { Page } from "@/components/Page";

export default function AthleteDiary() {
  const { user } = useAuth();
  return (
    <Page width="narrow">
      <PageHeader
        title="Diario alimentare"
        description="Annota cosa mangi ogni giorno. Lo leggono anche il coach e il nutrizionista che ti seguono."
      />
      {user && <FoodDiary athleteId={user.id} editable />}
    </Page>
  );
}
