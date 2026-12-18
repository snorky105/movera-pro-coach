import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ConfirmButton } from "@/components/ConfirmButton";
import { SessionDialog } from "@/components/sport/SessionDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useSports } from "@/hooks/useSports";
import { toast } from "@/hooks/use-toast";
import { useToday } from "@/hooks/useToday";
import { addDays, formatDate } from "@/lib/dates";
import { formatDistance } from "@/lib/effort";
import { formatNumber } from "@/lib/numbers";
import { setLogsKey } from "@/lib/setLogs";
import {
  deleteSession, fetchPlanDistances, sessionLoad, sessionsKey, weeklyDistance, weeklyLoad, type SportSession,
} from "@/lib/sportData";
import { DISCIPLINES } from "@/lib/sports";
import { formatMinutes, mondayOf } from "@/lib/training";

const NAMES = { run: "Corsa", bike: "Bici", swim: "Nuoto" } as const;

/** Allenamenti e gare dello sport: carico settimanale, distanza, elenco. Li registra solo l'atleta. */
export function SportSessions({ athleteId, own, sport, sessions }: {
  athleteId: string;
  own: boolean;
  sport: string;
  sessions: SportSession[];
}) {
  const { nameOf } = useSports();
  const queryClient = useQueryClient();
  const today = useToday();
  const monday = mondayOf(today);
  const [editing, setEditing] = useState<SportSession | "new" | null>(null);
  const distances = useQuery({
    queryKey: [...setLogsKey(athleteId), "distanze", monday],
    queryFn: () => fetchPlanDistances(athleteId, monday),
  });
  const remove = useMutation({
    mutationFn: deleteSession,
    onError: (e) => toast({ title: "Seduta non eliminata", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: sessionsKey(athleteId) }),
  });

  const weeks = weeklyLoad(sessions, today);
  const week = weeks[weeks.length - 1];
  const before = weeks.slice(-5, -1);
  const usual = before.reduce((sum, w) => sum + w.load, 0) / before.length;
  const meters = weeklyDistance(sessions, distances.data ?? [], monday);
  const done = (Object.keys(NAMES) as (keyof typeof NAMES)[]).filter((k) => meters[k] > 0);

  return (
    <Card className="p-6 border-border/60">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div>
          <h2 className="font-display text-xl font-bold">Sedute e gare</h2>
          <p className="text-sm text-muted-foreground mt-0.5">Allenamenti sul campo, partite e gare di tutti gli sport</p>
        </div>
        {own && (
          <Button variant="outline" className="gap-1.5" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Registra seduta
          </Button>
        )}
      </div>
      <dl className="flex flex-wrap gap-x-10 gap-y-4 mb-5">
        <Figure label="Tempo, questa settimana" value={week.minutes ? formatMinutes(week.minutes) : "0 min"} />
        <Figure label="Carico, questa settimana" value={formatNumber(week.load, 0)} />
        <Figure label="Carico medio, 4 settimane prima" value={formatNumber(usual, 0)} />
        {done.map((k) => <Figure key={k} label={`${NAMES[k]}, questa settimana`} value={formatDistance(Math.round(meters[k]), k === "swim")} />)}
      </dl>
      {distances.error && <p className="text-sm text-destructive mb-3">Distanze delle schede non disponibili: {distances.error.message}</p>}
      {sessions.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Nessuna seduta registrata nelle ultime 8 settimane.</p>
      ) : (
        <>
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeks} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                  dataKey="monday"
                  tickFormatter={(d) => formatDate(d, "d MMM")}
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis width={44} stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  cursor={{ fill: "hsl(var(--muted))" }}
                  labelFormatter={(d) => `Settimana dal ${formatDate(String(d), "d MMM")} al ${formatDate(addDays(String(d), 6), "d MMM")}`}
                  formatter={(v: number) => [formatNumber(v, 0), "Carico"]}
                  contentStyle={{
                    backgroundColor: "hsl(var(--popover))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                  itemStyle={{ color: "hsl(var(--popover-foreground))" }}
                />
                <Bar dataKey="load" name="Carico" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Carico = minuti per fatica percepita (da 1 a 10). Non comprende i pesi registrati nella scheda.
          </p>
          <ul aria-label="Sedute" className="mt-5 max-h-96 overflow-auto divide-y divide-border/60 text-sm">
            {sessions.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-2.5 pr-2">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{nameOf(s.sport)}{s.is_match && ", gara o partita"}</p>
                  <p className="text-muted-foreground tabular-nums">
                    {[
                      formatDate(s.session_date), formatMinutes(s.duration_min),
                      s.distance_m && formatDistance(s.distance_m, DISCIPLINES[s.sport] === "swim"),
                      `fatica ${s.rpe}`, `carico ${sessionLoad(s)}`,
                    ].filter(Boolean).join(", ")}
                  </p>
                  {s.notes && <p className="text-muted-foreground break-words">{s.notes}</p>}
                </div>
                {own && (
                  <>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      aria-label={`Modifica seduta del ${formatDate(s.session_date)}`}
                      onClick={() => setEditing(s)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <ConfirmButton
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      aria-label={`Elimina seduta del ${formatDate(s.session_date)}`}
                      disabled={remove.isPending}
                      title="Eliminare questa seduta?"
                      description="Verrà eliminata definitivamente."
                      confirmLabel="Elimina"
                      onConfirm={() => remove.mutate(s.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </ConfirmButton>
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {editing && (
        <SessionDialog
          athleteId={athleteId}
          sport={sport}
          session={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </Card>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-display text-2xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}
