import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { IntervalTimer } from "@/components/sport/IntervalTimer";
import { SportSessions } from "@/components/sport/SportSessions";
import { SportTests } from "@/components/sport/SportTests";
import { SportTools } from "@/components/sport/SportTools";
import { Skeleton } from "@/components/ui/skeleton";
import { useSports } from "@/hooks/useSports";
import { useToday } from "@/hooks/useToday";
import { checkInsKey, fetchCheckIns } from "@/lib/checkins";
import { addDays } from "@/lib/dates";
import { fetchWorkoutPlans, plansKey } from "@/lib/plans";
import { fetchSessions, fetchTests, sessionsKey, testsKey } from "@/lib/sportData";
import { sportConfig } from "@/lib/sports";
import { mondayOf } from "@/lib/training";
import { latestOf } from "@/lib/zones";

const storageKey = (athleteId: string) => `movera:sport:${athleteId}`;

/** Test, zone, sedute e timer dello sport scelto. `canTest`: chi può registrare i test, cioè atleta e coach. */
export function SportPanel({ athleteId, own = false, canTest }: { athleteId: string; own?: boolean; canTest: boolean }) {
  const today = useToday();
  const { sports, error: sportsError } = useSports();
  const [picked, setPicked] = useState(() => localStorage.getItem(storageKey(athleteId)));
  const since = addDays(mondayOf(today), -7 * 7);
  const weightSince = addDays(today, -90);

  const plans = useQuery({ queryKey: plansKey("workout_plans", athleteId), queryFn: () => fetchWorkoutPlans(athleteId) });
  const tests = useQuery({ queryKey: testsKey(athleteId), queryFn: () => fetchTests(athleteId) });
  const sessions = useQuery({ queryKey: [...sessionsKey(athleteId), since], queryFn: () => fetchSessions(athleteId, since) });
  const checkIns = useQuery({
    queryKey: [...checkInsKey(athleteId), weightSince],
    queryFn: () => fetchCheckIns(athleteId, weightSince),
  });

  const error = sportsError ?? plans.error ?? tests.error ?? sessions.error ?? checkIns.error;
  if (error) return <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>;
  if (!sports.length || plans.isPending || tests.isPending || sessions.isPending || checkIns.isPending) return <Skeleton className="h-96" />;

  // Finché non si sceglie: lo sport della scheda attiva, poi quello dell'ultima seduta.
  const sport =
    [picked, plans.data.find((p) => p.status === "active" && p.sport)?.sport, sessions.data[0]?.sport].find((id) =>
      sports.some((s) => s.id === id),
    ) ?? sports[0].id;
  const config = sportConfig(sport);
  const weight = checkIns.data.find((c) => c.weight_kg !== null)?.weight_kg ?? null;

  return (
    <div className="space-y-6">
      <label className="block max-w-xs space-y-1.5">
        <span className="text-sm font-medium">Sport</span>
        <select
          className="block h-11 w-full rounded-md border border-input bg-background px-3"
          value={sport}
          onChange={(e) => {
            localStorage.setItem(storageKey(athleteId), e.target.value);
            setPicked(e.target.value);
          }}
        >
          {sports.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <SportSessions athleteId={athleteId} own={own} sport={sport} sessions={sessions.data} />
      <SportTests key={sport} athleteId={athleteId} own={own} canEdit={canTest} tests={config.tests} results={tests.data} />
      <SportTools config={config} latest={latestOf(tests.data)} weight={weight} />
      {canTest && <IntervalTimer key={`timer-${sport}`} timers={config.timers} />}
    </div>
  );
}
