import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToday } from "@/hooks/useToday";
import { CALENDAR_KEY, fetchPlanned } from "@/lib/agenda";
import { addDays, formatDate } from "@/lib/dates";
import { formatNumber } from "@/lib/numbers";
import { fetchWorkoutPlans, plansKey, type WorkoutPlan } from "@/lib/plans";
import {
  doneVolume,
  exerciseHistories,
  fetchTrainingLogs,
  METRICS,
  mondayOf,
  musclesIn,
  trainingKey,
  volumeOf,
  type ExerciseHistory,
  type Metric,
  type TrainingLog,
} from "@/lib/training";

const SELECT = "h-10 max-w-full rounded-md border border-input bg-background px-3 text-sm";
const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Serie per muscolo della settimana e andamento di ogni esercizio nell'ultimo anno. */
export function TrainingProgress({ athleteId }: { athleteId: string }) {
  const today = useToday();
  const since = addDays(mondayOf(today), -52 * 7);
  const logs = useQuery({
    queryKey: [...trainingKey(athleteId), since],
    queryFn: () => fetchTrainingLogs(athleteId, since),
  });
  const plans = useQuery({
    queryKey: plansKey("workout_plans", athleteId),
    queryFn: () => fetchWorkoutPlans(athleteId),
  });
  const error = logs.error ?? plans.error;
  if (error) return <p className="text-sm text-destructive">Allenamenti non disponibili: {error.message}</p>;
  if (logs.isPending || plans.isPending) return <Skeleton className="h-60" />;
  return (
    <>
      <WeeklyVolume athleteId={athleteId} logs={logs.data} plans={plans.data} today={today} since={since} />
      <ExerciseTrend histories={exerciseHistories(logs.data)} />
    </>
  );
}

function WeeklyVolume({ athleteId, logs, plans, today, since }: {
  athleteId: string;
  logs: TrainingLog[];
  plans: WorkoutPlan[];
  today: string;
  since: string;
}) {
  const current = mondayOf(today);
  const [monday, setMonday] = useState(current);
  const sunday = addDays(monday, 6);
  const planned = useQuery({
    queryKey: [...CALENDAR_KEY, "volume", athleteId, monday],
    queryFn: () => fetchPlanned([athleteId], monday, sunday),
  });

  const blocks = plans.flatMap((p) => p.blocks.map((b) => ({ ...b, planId: p.id, status: p.status })));
  // Con il calendario valgono i giorni programmati. Senza, la scheda attiva dice solo la settimana in corso.
  const scheduled = (planned.data ?? []).flatMap((w) =>
    blocks.filter((b) => b.planId === w.plan_id && (!w.block_id || b.id === w.block_id)),
  );
  const expected = scheduled.length ? scheduled : monday === current ? blocks.filter((b) => b.status === "active") : [];
  const target = volumeOf(expected.flatMap((b) => b.exercises));
  const done = doneVolume(
    logs.filter((l) => l.log_date >= monday && l.log_date <= sunday),
    blocks.flatMap((b) => b.exercises),
  );
  const muscles = musclesIn(done, target);
  const hasTarget = musclesIn(target).length > 0;
  const top = Math.max(1, ...muscles.flatMap((m) => [done.sets[m] ?? 0, target.sets[m] ?? 0]));
  const width = (sets: number) => ({ width: `${(sets / top) * 100}%` });

  return (
    <Card className="p-6 border-border/60">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div>
          <h2 className="font-display text-xl font-bold">Serie per muscolo</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Settimana dal {formatDate(monday, "d MMM")} al {formatDate(sunday)}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="icon"
            variant="outline"
            aria-label="Settimana precedente"
            disabled={monday <= since}
            onClick={() => setMonday(addDays(monday, -7))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            size="icon"
            variant="outline"
            aria-label="Settimana successiva"
            disabled={monday >= current}
            onClick={() => setMonday(addDays(monday, 7))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
      {planned.error && <p className="text-sm text-destructive mb-3">Programma non disponibile: {planned.error.message}</p>}
      {muscles.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Nessuna serie in questa settimana.</p>
      ) : (
        <>
          <ul aria-label="Serie per muscolo" className="space-y-3">
            {muscles.map((m) => {
              const did = done.sets[m] ?? 0;
              const goal = target.sets[m] ?? 0;
              return (
                <li key={m} className="grid grid-cols-[5.25rem_1fr_5rem] items-center gap-2 sm:gap-4 text-sm">
                  <span>{m}</span>
                  <span aria-hidden className="relative h-4">
                    <span className="absolute inset-y-0 left-0 rounded-r bg-primary-soft" style={width(goal)} />
                    <span className="absolute inset-y-1 left-0 rounded-r bg-primary" style={width(did)} />
                  </span>
                  <span className="text-right tabular-nums">
                    <strong>{formatNumber(did)}</strong>
                    {hasTarget && ` di ${formatNumber(goal)}`}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-2.5 w-4 rounded-sm bg-primary" /> Fatte
            </span>
            {hasTarget && (
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="h-2.5 w-4 rounded-sm bg-primary-soft" /> Previste
              </span>
            )}
            <span>I muscoli secondari contano mezza serie.</span>
          </p>
        </>
      )}
      {done.unknown.length > 0 && (
        <p className="mt-3 text-sm">Senza muscolo, quindi non contati: {done.unknown.join(", ")}.</p>
      )}
    </Card>
  );
}

function ExerciseTrend({ histories }: { histories: ExerciseHistory[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [wanted, setWanted] = useState<Metric>("max");
  const history = histories.find((h) => h.key === picked) ?? histories[0];
  const available = (Object.keys(METRICS) as Metric[]).filter((m) => history?.sessions.some((s) => s[m] !== null));
  const metric = available.includes(wanted) ? wanted : (available[0] ?? "max");
  const { label, unit } = METRICS[metric];
  const points = (history?.sessions ?? []).flatMap((s) => {
    const value = s[metric];
    return value === null ? [] : [{ day: s.day, at: Date.parse(s.day), value }];
  });
  const best = points.reduce<(typeof points)[number] | null>((a, p) => (a && a.value >= p.value ? a : p), null);
  const show = (n: number) => `${formatNumber(n)} ${unit}`;

  return (
    <Card className="p-6 border-border/60">
      <h2 className="font-display text-xl font-bold">Progressi per esercizio</h2>
      <p className="text-sm text-muted-foreground mt-0.5 mb-5">Ultimi 12 mesi, anche da schede diverse</p>
      {!history || !best ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Nessuna serie con ripetizioni registrata.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
            <div className="flex min-w-0 flex-wrap gap-3">
              <select aria-label="Esercizio" className={SELECT} value={history.key} onChange={(e) => setPicked(e.target.value)}>
                {histories.map((h) => <option key={h.key} value={h.key}>{h.name}</option>)}
              </select>
              <select
                aria-label="Dato da mostrare"
                className={SELECT}
                value={metric}
                onChange={(e) => setWanted(e.target.value as Metric)}
              >
                {available.map((m) => <option key={m} value={m}>{METRICS[m].label}</option>)}
              </select>
            </div>
            <dl>
              <dt className="text-xs text-muted-foreground">Migliore, {formatDate(best.day)}</dt>
              <dd className="font-display text-2xl font-bold">{show(best.value)}</dd>
            </dl>
          </div>
          {points.length > 1 ? (
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={points} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
                  <XAxis
                    dataKey="at"
                    type="number"
                    scale="time"
                    domain={["dataMin", "dataMax"]}
                    tickFormatter={(t) => formatDate(dayOf(t), "d MMM")}
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={40}
                  />
                  <YAxis
                    domain={["auto", "auto"]}
                    tickFormatter={(v) => formatNumber(v, 0)}
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    labelFormatter={(t) => formatDate(dayOf(Number(t)))}
                    formatter={(v: number) => [show(v), label]}
                    contentStyle={{
                      backgroundColor: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                    itemStyle={{ color: "hsl(var(--popover-foreground))" }}
                  />
                  <Line
                    dataKey="value"
                    name={label}
                    stroke="hsl(var(--chart-1))"
                    strokeWidth={2}
                    dot={{ r: 4, strokeWidth: 0, fill: "hsl(var(--chart-1))" }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Il grafico compare dalla seconda sessione.</p>
          )}
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer text-muted-foreground">Tutte le sessioni ({points.length})</summary>
            <ul className="mt-3 max-h-60 overflow-auto divide-y divide-border/60">
              {[...points].reverse().map((p) => (
                <li key={p.day} className="flex justify-between gap-4 py-1.5 pr-2 tabular-nums">
                  <span>{formatDate(p.day)}</span>
                  <span>{show(p.value)}</span>
                </li>
              ))}
            </ul>
          </details>
          {metric === "max" && (
            <p className="mt-3 text-xs text-muted-foreground">
              Stima calcolata dalle serie fino a 12 ripetizioni (formula di Epley). Non è un massimale provato.
            </p>
          )}
        </>
      )}
    </Card>
  );
}
