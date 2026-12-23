import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToday } from "@/hooks/useToday";
import { CALENDAR_KEY, fetchAppointments, fetchPlanned, isCurrent, plannedTitle } from "@/lib/agenda";
import { cyclesKey, fetchCycles, planAt, weekAt } from "@/lib/cycles";
import { addDays, formatDate, toDay } from "@/lib/dates";
import { groupExercises } from "@/lib/exerciseGroups";
import { fetchWorkoutPlans, plansKey, type WorkoutExercise } from "@/lib/plans";
import { progressOf, suggestBlock } from "@/lib/session";
import { fetchSetLogs, setLogsKey } from "@/lib/setLogs";
import { formatMinutes, sessionMinutes } from "@/lib/training";
import { cn } from "@/lib/utils";

const CALENDAR = "/app/atleta/calendario";
const WORKOUTS = "/app/atleta/schede";

/** Cosa fa oggi l'atleta, con un solo pulsante, e i sette giorni che lo aspettano. */
export function TodayCard({ athleteId }: { athleteId: string }) {
  const today = useToday();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const agenda = useQuery({
    queryKey: [...CALENDAR_KEY, "week", athleteId, today],
    queryFn: async () => {
      const [planned, appointments] = await Promise.all([
        fetchPlanned([athleteId], today, addDays(today, 6)),
        fetchAppointments("athlete_id", athleteId, today, addDays(today, 6)),
      ]);
      return {
        planned: planned.filter((p) => isCurrent(p, today)),
        appointments: appointments.filter((a) => !a.cancelled_at).map((a) => ({ ...a, day: toDay(new Date(a.starts_at)) })),
      };
    },
  });
  // Stesse chiavi della pagina "Le mie schede": aprendola i dati ci sono già.
  const plans = useQuery({ queryKey: plansKey("workout_plans", athleteId), queryFn: () => fetchWorkoutPlans(athleteId) });
  const since = addDays(today, -60);
  const logs = useQuery({ queryKey: [...setLogsKey(athleteId), since], queryFn: () => fetchSetLogs(athleteId, since) });

  const cycles = useQuery({ queryKey: cyclesKey(athleteId), queryFn: () => fetchCycles(athleteId) });

  const error = agenda.error ?? plans.error ?? logs.error;
  if (error) return <p className="mb-6 text-sm text-destructive">Agenda non disponibile: {error.message}</p>;
  if (!agenda.data || !plans.data || !logs.data || cycles.isPending) return <Skeleton className="mb-6 h-72" />;

  const { planned, appointments } = agenda.data;
  const active = plans.data.filter((p) => p.status === "active");
  const due = planned.find((p) => p.day === today);
  const written = active.find((p) => p.id === due?.plan_id) ?? active[0];
  const plan = written && planAt(written, weekAt(cycles.data ?? [], today));
  const { block } = plan ? suggestBlock(plan, planned, logs.data, today) : { block: undefined };
  const groups = block ? (groupExercises(block.exercises) as WorkoutExercise[][]) : [];
  const progress = groups.map((g) => progressOf(g, logs.data, today));
  const started = progress.some((p) => p.did > 0);
  const finished = progress.filter((p) => p.done).length;
  const complete = started && finished === groups.length;
  const minutes = block && sessionMinutes(block.exercises);
  const next = planned.find((p) => p.day > today);
  const training = !!block && (!!due || started);

  return (
    <section aria-label="Oggi" className="mb-6 overflow-hidden rounded-lg bg-primary text-primary-foreground">
      <div className="p-5 md:p-6">
        <h2 className="font-display text-2xl font-bold text-balance break-words">
          {training ? block.title : active.length ? "Oggi niente allenamento" : "Nessuna scheda attiva"}
        </h2>
        <p className="mt-1 text-sm">
          {complete
            ? "Allenamento completo. Ottimo lavoro!"
            : started
              ? `${finished} di ${groups.length} esercizi registrati`
              : training
                ? [plan?.title, `${groups.length} esercizi`, minutes && `circa ${formatMinutes(minutes)}`].filter(Boolean).join(", ")
                : next
                  ? `Il prossimo è ${formatDate(next.day, "EEEE d MMMM")}: ${plannedTitle(next)}.`
                  : active.length
                    ? "Nei prossimi giorni non c'è nulla in calendario."
                    : "Creane una tu, oppure chiedila al tuo coach."}
        </p>
        {training && !complete && (
          <ol className="mt-4 space-y-1 text-sm">
            {groups.slice(0, 5).map(([e], i) => (
              <li key={e.id} className={cn("flex gap-3", progress[i].done && "line-through opacity-80")}>
                <span aria-hidden className="w-4 text-right tabular-nums">{i + 1}</span>
                <span className="min-w-0 break-words">{e.exercise_name}</span>
              </li>
            ))}
            {groups.length > 5 && <li className="pl-7">e altri {groups.length - 5}</li>}
          </ol>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <Button size="lg" className={cn("w-full font-semibold sm:w-auto", training && !complete ? "bg-lane-yellow text-foreground hover:bg-white" : "bg-white text-foreground hover:bg-lane-yellow")} asChild>
            <Link to={WORKOUTS}>
              {complete ? "Rivedi le serie" : started ? "Continua l'allenamento" : training ? "Inizia l'allenamento" : "Apri le schede"}
            </Link>
          </Button>
        </div>
        {appointments.filter((a) => a.day === today).map((a) => (
          <p key={a.id} className="mt-4 rounded-md bg-lane-pink px-3 py-2 text-sm text-foreground">
            <strong className="tabular-nums">{formatDate(a.starts_at, "HH:mm")}</strong> {a.title}
            {a.professional?.full_name && `, con ${a.professional.full_name}`}
          </p>
        ))}
      </div>
      <ol aria-label="Prossimi 7 giorni" className="grid grid-cols-7 border-t-2 border-white/30">
        {days.map((day) => {
          const work = planned.filter((p) => p.day === day);
          const meets = appointments.filter((a) => a.day === day);
          const what = [...work.map(plannedTitle), ...meets.map((a) => `${formatDate(a.starts_at, "HH:mm")} ${a.title}`)];
          return (
            <li key={day} className={cn("border-l-2 border-white/30 first:border-l-0", day === today && "bg-black/20")}>
              <Link
                to={`${CALENDAR}?giorno=${day}`}
                aria-label={`${formatDate(day, "EEEE d MMMM")}: ${what.join(", ") || "niente in programma"}`}
                className="flex h-full min-h-16 touch-manipulation flex-col items-center gap-1 py-2.5 text-xs transition-colors hover:bg-black/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
              >
                <span className="capitalize">{day === today ? "Oggi" : formatDate(day, "EEE")}</span>
                <span className="text-sm font-bold tabular-nums">{formatDate(day, "d")}</span>
                <span aria-hidden className="flex h-2 gap-1">
                  {work.length > 0 && <span className="h-2 w-4 rounded-sm bg-lane-yellow" />}
                  {meets.length > 0 && <span className="h-2 w-2 rounded-sm bg-lane-pink" />}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
