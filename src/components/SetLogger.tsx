import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/dates";
import { formatDistance, formatDuration, parseDistance, parseDuration, tidy } from "@/lib/effort";
import { parseNumber, rangeError, toInput } from "@/lib/numbers";
import type { WorkoutExercise } from "@/lib/plans";
import { unwrap } from "@/lib/query";
import { restLabel } from "@/lib/restText";
import { describeSets, lastSession, setLogsKey, type SetLog } from "@/lib/setLogs";
import { DEFAULT_REST, fetchPreviousSets, newRecord } from "@/lib/training";
import { effortError } from "@/lib/workoutForm";

type Props = {
  athleteId: string;
  exercise: WorkoutExercise;
  /** Righe dello stesso esercizio, se le serie hanno parametri diversi, e posto di questa. */
  group: WorkoutExercise[];
  position: number;
  logs: SetLog[];
  today: string;
  onRest: (seconds: number) => void;
};
type SetForm = { reps: string; load: string; distance: string; duration: string };
type Row = Pick<SetLog, "set_number" | "reps" | "load_kg" | "distance_m" | "duration_s">;

const EMPTY: SetForm = { reps: "", load: "", distance: "", duration: "" };
const isEmpty = (r: Row) =>
  r.reps === null && r.load_kg === null && r.distance_m === null && r.duration_s === null;

/** Ciò che l'atleta ha eseguito oggi per un esercizio della scheda. */
export function SetLogger({ athleteId, exercise, group, position, logs, today, onRest }: Props) {
  const queryClient = useQueryClient();
  const { kind } = exercise;
  const prefix = group.length > 1 ? `Gruppo ${position + 1}, serie` : "Serie";
  const title = `${exercise.exercise_name}${group.length > 1 ? `, gruppo ${position + 1}` : ""}`;
  const previous = lastSession(logs, exercise.id, today);
  const done = logs.filter((l) => l.workout_exercise_id === exercise.id && l.log_date === today);
  const [sets, setSets] = useState<SetForm[]>(() => {
    const count = Math.max(exercise.sets ?? 1, ...done.map((l) => l.set_number));
    return Array.from({ length: count }, (_, i) => {
      const log = done.find((l) => l.set_number === i + 1);
      if (!log) return EMPTY;
      return {
        reps: toInput(log.reps),
        load: toInput(log.load_kg),
        distance: log.distance_m === null ? "" : formatDistance(log.distance_m),
        duration: log.duration_s === null ? "" : formatDuration(log.duration_s),
      };
    });
  });
  const patch = (i: number, p: Partial<SetForm>) =>
    setSets((prev) => prev.map((s, j) => (j === i ? { ...s, ...p } : s)));

  // Anche ciò che è già scritto resta visibile, se il coach cambia tipo all'esercizio.
  const has = (f: keyof SetForm) => sets.some((s) => s[f] !== "");
  const show = {
    reps: kind === "load" || has("reps"),
    load: kind === "load" || kind === "time" || has("load"),
    distance: (kind === "time" && exercise.distance_m !== null) || has("distance"),
    duration: kind !== "load" || has("duration"),
  };

  // Chi deve fare 10 km e scrive "9" intende chilometri.
  const prescribed = exercise.distance_m;
  const readDistance = (text: string) => parseDistance(text, prescribed !== null && prescribed >= 1000 ? "km" : "m");
  /** Chi scrive solo il tempo ha percorso la distanza prevista, mostrata nel campo vuoto. */
  const effort = (s: SetForm) => {
    const duration_s = parseDuration(s.duration);
    return { duration_s, distance_m: readDistance(s.distance) ?? (show.distance && duration_s !== null ? prescribed : null) };
  };

  const save = useMutation({
    mutationFn: async (rows: Row[]) => {
      const filled = rows.filter((r) => !isEmpty(r));
      const cleared = rows.filter(isEmpty).map((r) => r.set_number);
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
      // Le serie sono già salvate: se il confronto non riesce si rinuncia solo all'avviso.
      // Contano anche gli altri gruppi di oggi: non è un record ciò che è stato battuto un'ora prima.
      const others = logs.filter((l) => l.log_date === today && l.workout_exercise_id !== exercise.id && group.some((e) => e.id === l.workout_exercise_id));
      const before = [...(await fetchPreviousSets(athleteId, exercise.exercise_name, today).catch(() => [])), ...others];
      const record = newRecord(before, filled);
      return record === newRecord(before, done) ? null : record;
    },
    onSuccess: (record) =>
      toast(
        record
          ? { title: "Nuovo record personale!", description: `${exercise.exercise_name}: ${record}` }
          : { title: "Serie salvate", description: title },
      ),
    onError: (e) => toast({ title: "Serie non salvate", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: setLogsKey(athleteId) }),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const rows = sets.map((s, i) => ({
      set_number: i + 1,
      reps: parseNumber(s.reps),
      load_kg: parseNumber(s.load),
      ...effort(s),
    }));
    const problem =
      rangeError(
        rows.flatMap((r): Parameters<typeof rangeError>[0] => [
          [r.reps, { label: `Serie ${r.set_number}, ripetizioni`, min: 0, max: 1000, integer: true }],
          [r.load_kg, { label: `Serie ${r.set_number}, carico`, min: 0, max: 9999 }],
        ]),
      ) ?? rows.map((r) => effortError(`Serie ${r.set_number}`, r.distance_m, r.duration_s)).find(Boolean);
    if (problem) {
      toast({ title: "Controlla i dati", description: problem, variant: "destructive" });
      return;
    }
    save.mutate(rows);
  };

  return (
    <form onSubmit={submit} noValidate className="mt-3 space-y-3" aria-label={`Serie di ${title}`}>
      {previous.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Ultima volta ({formatDate(previous[0].log_date)}): {describeSets(previous)}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {sets.map((s, i) => {
          const input = (field: keyof SetForm, label: string, placeholder: string, width: string, mode?: "numeric" | "decimal") =>
            show[field] && (
              <Input
                className={`h-9 ${width}`}
                inputMode={mode}
                placeholder={placeholder}
                aria-label={`${prefix} ${i + 1}, ${label}`}
                value={s[field]}
                onChange={(e) => patch(i, { [field]: e.target.value })}
                onBlur={() => {
                  if (field === "distance")
                    patch(i, { distance: tidy(s.distance, readDistance(s.distance), formatDistance) });
                  if (field === "duration") patch(i, { duration: tidy(s.duration, parseDuration(s.duration), formatDuration) });
                }}
              />
            );
          return (
            <div key={i} className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-muted-foreground w-4 text-right">{i + 1}</span>
              {input("reps", "ripetizioni", "rip.", "w-16", "numeric")}
              {input("distance", "distanza", prescribed !== null ? formatDistance(prescribed) : "metri", "w-[5.25rem]")}
              {input("duration", "tempo in minuti e secondi", "min:sec", "w-[5.25rem]")}
              {input("load", "carico in kg", "kg", "w-16", "decimal")}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={save.isPending}>
          {save.isPending ? "Salvataggio..." : "Salva serie"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={sets.length >= 50}
          onClick={() => setSets((prev) => [...prev, EMPTY])}
        >
          Aggiungi serie
        </Button>
        {(kind === "load" || !!restLabel(exercise)) && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={`Avvia recupero, ${title}`}
            onClick={() => onRest(exercise.rest_seconds || DEFAULT_REST)}
          >
            Recupero {restLabel(exercise) ?? formatDuration(DEFAULT_REST)}
          </Button>
        )}
      </div>
    </form>
  );
}
