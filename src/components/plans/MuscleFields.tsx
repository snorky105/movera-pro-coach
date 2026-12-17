import { MUSCLES, musclesOf, type Muscle } from "@/lib/muscles";
import type { ExerciseForm } from "@/lib/workoutForm";

type Props = { exercise: ExerciseForm; index: number; onChange: (patch: Partial<ExerciseForm>) => void };

/** Muscoli riconosciuti dal nome, che chi scrive la scheda può correggere. */
export function MuscleFields({ exercise: e, index, onChange }: Props) {
  if (!e.exercise_name.trim()) return null;
  const worked = musclesOf({ exercise_name: e.exercise_name, muscle: e.muscle, secondary_muscles: e.secondary });
  const secondary = worked?.secondary ?? [];
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted-foreground">
        Muscoli: {worked ? [worked.primary, ...secondary].join(", ") : "da scegliere"}
      </summary>
      <div className="mt-3 space-y-3">
        <label className="block max-w-xs space-y-1.5">
          <span className="text-xs font-medium">Muscolo principale</span>
          <select
            aria-label={`Muscolo principale dell'esercizio ${index + 1}`}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={worked?.primary ?? ""}
            onChange={(ev) => {
              const muscle = ev.target.value as Muscle;
              onChange({ muscle, secondary: secondary.filter((m) => m !== muscle) });
            }}
          >
            {!worked && <option value="" disabled>Scegli</option>}
            {MUSCLES.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        {worked && (
          <fieldset>
            <legend className="text-xs font-medium mb-1.5">Muscoli secondari (mezza serie)</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {MUSCLES.filter((m) => m !== worked.primary).map((m) => (
                <label key={m} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    className="accent-primary"
                    checked={secondary.includes(m)}
                    onChange={(ev) =>
                      onChange({
                        muscle: worked.primary,
                        secondary: ev.target.checked ? [...secondary, m] : secondary.filter((x) => x !== m),
                      })
                    }
                  />
                  {m}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </div>
    </details>
  );
}
