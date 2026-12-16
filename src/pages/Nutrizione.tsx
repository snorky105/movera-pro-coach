import { NutritionPlans } from "@/components/plans/NutritionPlans";
import { RosterPlans } from "@/components/plans/RosterPlans";
import { RosterPage } from "@/components/RosterPage";
import { useAuth } from "@/hooks/useAuth";

/** Piani alimentari: il nutrizionista li gestisce, il coach vede solo quelli attivi. */
export default function Nutrizione() {
  const { activeRole } = useAuth();
  const editable = activeRole === "nutrizionista";
  return (
    <RosterPage
      eyebrow="Piani alimentari"
      title="Piani nutrizionali"
      description={
        editable
          ? "Scegli un atleta per creare, modificare e attivare i suoi piani."
          : "Piani attivi impostati dal nutrizionista, in sola lettura."
      }
      overview={(athletes, select) => (
        <RosterPlans table="nutrition_plans" athletes={athletes} editable={editable} onSelect={select} />
      )}
      detail={(a) => <NutritionPlans athleteId={a.id} editable={editable} />}
    />
  );
}
