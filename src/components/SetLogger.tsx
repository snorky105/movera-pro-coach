import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Timer } from "lucide-react";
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
import { describeSet, lastSession, setLogsKey, type SetLog } from "@/lib/setLogs";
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
  /** Tutte le serie previste di questa riga sono salvate. */
  onComplete?: () => void;
};
type SetForm = { reps: string; load: string; distance: string; duration: string };
type Row = Pick<SetLog, "set_number" | "reps" | "load_kg" | "distance_m" | "duration_s">;

const EMPTY: SetForm = { reps: "", load: "", distance: "", duration: "" };
const isEmpty = (r: Row) =>
  r.reps === null && r.load_kg === null && r.distance_m === null && r.duration_s === null;

/** Ciò che l'atleta ha eseguito oggi per un esercizio della scheda. */
export function SetLogger({ athleteId, exercise, group, position, logs, today, onRest, onComplete }: Props) {
  const queryClient = useQueryClient();
  const { kind } = exercise;
  const prefix = group.length > 1 ? `Gruppo ${position + 1}, serie` : "Serie";
  const title = `${exercise.exercise_name}${group.length > 1 ? `, gruppo ${position + 1}` : ""}`;
  const previous = lastSession(logs, exercise.id, today);
  const done = logs.filter((l) => l.workout_exercise_id === exercise.id && l.log_date === today);
  const toForm = (log: SetLog): SetForm => ({
    reps: toInput(log.reps),
    load: toInput(log.load_kg),
    distance: log.distance_m === null ? "" : formatDistance(log.distance_m),
    duration: log.duration_s === null ? "" : formatDuration(log.duration_s),
  });
  const [sets, setSets] = useState<SetForm[]>(() => {
    const count = Math.max(exercise.sets ?? 1, ...done.map((l) => l.set_number));
    return Array.from({ length: count }, (_, i) => {
      const log = done.find((l) => l.set_number === i + 1);
      return log ? toForm(log) : EMPTY;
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
    onSuccess: (record, rows) => {
      toast(
        record
          ? { title: "Nuovo record personale!", description: `${exercise.exercise_name}: ${record}` }
          : { title: "Serie salvate", description: title },
      );
      if (rows.filter((r) => !isEmpty(r)).length >= (exercise.sets ?? 1)) onComplete?.();
    },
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

  const fields = [
    { key: "reps", head: "Rip.", label: "ripetizioni", placeholder: exercise.reps?.slice(0, 5) ?? "", mode: "numeric" },
    { key: "distance", head: "Distanza", label: "distanza", placeholder: prescribed !== null ? formatDistance(prescribed) : "metri", mode: undefined },
    { key: "duration", head: "Tempo", label: "tempo in minuti e secondi", placeholder: "min:sec", mode: undefined },
    { key: "load", head: "Kg", label: "carico in kg", placeholder: "kg", mode: "decimal" },
  ] as const;
  const shown = fields.filter((f) => show[f.key]);
  const before = (n: number) => previous.find((l) => l.set_number === n);
  const columns = { gridTemplateColumns: `1.25rem ${previous.length ? "minmax(0,1.3fr) " : ""}repeat(${shown.length}, minmax(3.75rem, 1fr))` };

  return (
    <form onSubmit={submit} noValidate className="max-w-lg space-y-3" aria-label={`Serie di ${title}`}>
      <div className="space-y-2">
        <div aria-hidden className="grid items-center gap-2 text-xs text-muted-foreground" style={columns}>
          <span />
          {previous.length > 0 && <span>Il {formatDate(previous[0].log_date, "d MMM")}</span>}
          {shown.map((f) => <span key={f.key} className="text-center">{f.head}</span>)}
        </div>
        {sets.map((s, i) => {
          const old = before(i + 1);
          return (
            <div key={i} className="grid items-center gap-2" style={columns}>
              <span aria-hidden className="text-center text-sm font-semibold tabular-nums">{i + 1}</span>
              {previous.length > 0 && (
                <span className="text-xs tabular-nums text-muted-foreground">
                  <span className="sr-only">{prefix} {i + 1}, l'ultima volta: </span>{old ? describeSet(old) : "-"}
                </span>
              )}
              {shown.map((f) => (
                <Input
                  key={f.key}
                  className="h-11 px-1 text-center tabular-nums placeholder:text-muted-foreground/70"
                  inputMode={f.mode}
                  autoComplete="off"
                  enterKeyHint="done"
                  placeholder={f.placeholder}
                  aria-label={`${prefix} ${i + 1}, ${f.label}`}
                  value={s[f.key]}
                  onChange={(e) => patch(i, { [f.key]: e.target.value })}
                  onBlur={() => {
                    if (f.key === "distance") patch(i, { distance: tidy(s.distance, readDistance(s.distance), formatDistance) });
                    if (f.key === "duration") patch(i, { duration: tidy(s.duration, parseDuration(s.duration), formatDuration) });
                  }}
                />
              ))}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Salvataggio..." : "Salva serie"}
        </Button>
        {(kind === "load" || !!restLabel(exercise)) && (
          <Button
            type="button"
            variant="outline"
            aria-label={`Avvia recupero, ${title}`}
            onClick={() => onRest(exercise.rest_seconds || DEFAULT_REST)}
          >
            <Timer /> {restLabel(exercise) ?? formatDuration(DEFAULT_REST)}
          </Button>
        )}
        {previous.length > 0 && sets.every((s) => Object.values(s).every((v) => !v)) && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => setSets((prev) => prev.map((s, i) => { const old = before(i + 1); return old ? toForm(old) : s; }))}
          >
            Come l'ultima volta
          </Button>
        )}
        <Button type="button" variant="ghost" disabled={sets.length >= 50} onClick={() => setSets((prev) => [...prev, EMPTY])}>
          Aggiungi serie
        </Button>
      </div>
    </form>
  );
}
