import { ExerciseLibraryDialog } from "@/components/ExerciseLibraryDialog";
import { RosterPlans } from "@/components/plans/RosterPlans";
import { WorkoutPlans } from "@/components/plans/WorkoutPlans";
import { RosterPage } from "@/components/RosterPage";
import { Button } from "@/components/ui/button";

/** Area coach: schede degli atleti collegati. */
export default function Schede() {
  return (
    <RosterPage
      eyebrow="Programmazione"
      title="Schede di allenamento"
      description="Scegli un atleta per creare, modificare e attivare le sue schede."
      actions={<ExerciseLibraryDialog trigger={<Button variant="outline">Libreria esercizi</Button>} />}
      overview={(athletes, select) => (
        <RosterPlans table="workout_plans" athletes={athletes} editable onSelect={select} />
      )}
      detail={(a) => <WorkoutPlans athleteId={a.id} editable />}
    />
  );
}
