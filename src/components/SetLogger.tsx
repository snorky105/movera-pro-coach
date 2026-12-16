import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/dates";
import { parseNumber, rangeError, toInput } from "@/lib/numbers";
import type { WorkoutExercise } from "@/lib/plans";
import { unwrap } from "@/lib/query";
import { describeSets, lastSession, setLogsKey, type SetLog } from "@/lib/setLogs";

type Props = { athleteId: string; exercise: WorkoutExercise; logs: SetLog[]; today: string };

/** Carichi e ripetizioni eseguiti oggi per un esercizio della scheda. */
export function SetLogger({ athleteId, exercise, logs, today }: Props) {
  const queryClient = useQueryClient();
  const previous = lastSession(logs, exercise.id, today);
  const [sets, setSets] = useState(() => {
    const done = logs.filter((l) => l.workout_exercise_id === exercise.id && l.log_date === today);
    const count = Math.max(exercise.sets ?? 1, ...done.map((l) => l.set_number));
    return Array.from({ length: count }, (_, i) => {
      const log = done.find((l) => l.set_number === i + 1);
      return { reps: toInput(log?.reps), load: toInput(log?.load_kg) };
    });
  });
  const patch = (i: number, p: Partial<(typeof sets)[number]>) =>
    setSets((prev) => prev.map((s, j) => (j === i ? { ...s, ...p } : s)));

  const save = useMutation({
    mutationFn: async (rows: { set_number: number; reps: number | null; load_kg: number | null }[]) => {
      const filled = rows.filter((r) => r.reps !== null || r.load_kg !== null);
      const cleared = rows.filter((r) => r.reps === null && r.load_kg === null).map((r) => r.set_number);
      if (filled.length) {
        unwrap(
          await supabase.from("workout_set_logs").upsert(
            filled.map((r) => ({
              ...r,
              athlete_id: athleteId,
              workout_exercise_id: exercise.id,
              exercise_name: exercise.exercise_name,
              log_date: today,
            })),
            { onConflict: "workout_exercise_id,log_date,set_number" },
          ),
        );
      }
      if (cleared.length) {
        unwrap(
          await supabase
            .from("workout_set_logs")
            .delete()
            .eq("workout_exercise_id", exercise.id)
            .eq("log_date", today)
            .in("set_number", cleared),
        );
      }
    },
    onSuccess: () => toast({ title: "Serie salvate", description: exercise.exercise_name }),
    onError: (e) => toast({ title: "Serie non salvate", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: setLogsKey(athleteId) }),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const rows = sets.map((s, i) => ({ set_number: i + 1, reps: parseNumber(s.reps), load_kg: parseNumber(s.load) }));
    const problem = rangeError(
      rows.flatMap((r): Parameters<typeof rangeError>[0] => [
        [r.reps, { label: `Serie ${r.set_number}, ripetizioni`, min: 0, max: 1000, integer: true }],
        [r.load_kg, { label: `Serie ${r.set_number}, carico`, min: 0, max: 9999 }],
      ]),
    );
    if (problem) {
      toast({ title: "Controlla i dati", description: problem, variant: "destructive" });
      return;
    }
    save.mutate(rows);
  };

  return (
    <form onSubmit={submit} noValidate className="mt-3 space-y-3" aria-label={`Serie di ${exercise.exercise_name}`}>
      {previous.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Ultima volta ({formatDate(previous[0].log_date)}): {describeSets(previous)}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {sets.map((s, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground w-4 text-right">{i + 1}</span>
            <Input
              className="h-9 w-16"
              inputMode="numeric"
              placeholder="rip."
              aria-label={`Serie ${i + 1}, ripetizioni`}
              value={s.reps}
              onChange={(e) => patch(i, { reps: e.target.value })}
            />
            <Input
              className="h-9 w-20"
              inputMode="decimal"
              placeholder="kg"
              aria-label={`Serie ${i + 1}, carico in kg`}
              value={s.load}
              onChange={(e) => patch(i, { load: e.target.value })}
            />
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={save.isPending}>
          {save.isPending ? "Salvataggio..." : "Salva serie"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={sets.length >= 50}
          onClick={() => setSets((prev) => [...prev, { reps: "", load: "" }])}
        >
          Aggiungi serie
        </Button>
      </div>
    </form>
  );
}
