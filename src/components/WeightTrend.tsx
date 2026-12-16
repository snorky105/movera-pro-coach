import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToday } from "@/hooks/useToday";
import { checkInsKey, fetchCheckIns } from "@/lib/checkins";
import { addDays, formatDate } from "@/lib/dates";
import { formatNumber } from "@/lib/numbers";
import { weeklyChange, weightSeries } from "@/lib/weight";

const DAYS = 90;

export function WeightTrend({ athleteId }: { athleteId: string }) {
  const today = useToday();
  // 6 giorni in più: servono alla media mobile del primo giorno mostrato.
  const since = addDays(today, -(DAYS + 5));
  const { data, isPending, error } = useQuery({
    queryKey: [...checkInsKey(athleteId), since],
    queryFn: () => fetchCheckIns(athleteId, since),
  });

  const weighed = (data ?? []).filter((r) => r.weight_kg !== null && r.checkin_date <= today);
  const latest = weighed[0];
  const first = weighed[weighed.length - 1]?.checkin_date ?? today;
  const start = addDays(today, -(DAYS - 1));
  const change = weeklyChange(weighed, today);

  return (
    <Card className="p-6 shadow-soft border-border/60">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div>
          <h2 className="font-display text-xl font-semibold">Andamento peso</h2>
          <p className="text-sm text-muted-foreground mt-0.5">Ultimi {DAYS} giorni, in kg</p>
        </div>
        {latest && (
          <dl className="flex gap-8">
            <div>
              <dt className="text-xs text-muted-foreground">Ultimo peso</dt>
              <dd className="font-display text-2xl font-semibold">{formatNumber(latest.weight_kg!)} kg</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground" title="Media degli ultimi 7 giorni rispetto ai 7 precedenti">
                Variazione settimanale
              </dt>
              <dd className="font-display text-2xl font-semibold">
                {change === null ? "n/d" : `${change > 0 ? "+" : ""}${formatNumber(change, 2)} kg`}
              </dd>
            </div>
          </dl>
        )}
      </div>
      {error ? (
        <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>
      ) : isPending ? (
        <Skeleton className="h-[260px]" />
      ) : !latest ? (
        <p className="py-16 text-center text-sm text-muted-foreground">Nessuna pesata negli ultimi {DAYS} giorni.</p>
      ) : (
        <div className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={weightSeries(weighed, first > start ? first : start, today)}
              margin={{ top: 5, right: 10, left: -10, bottom: 0 }}
            >
              <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
              <XAxis
                dataKey="day"
                tickFormatter={(d) => formatDate(d, "d MMM")}
                stroke="hsl(var(--muted-foreground))"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                minTickGap={40}
              />
              <YAxis
                domain={[(min: number) => Math.floor(min - 0.5), (max: number) => Math.ceil(max + 0.5)]}
                stroke="hsl(var(--muted-foreground))"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                labelFormatter={(d) => formatDate(String(d))}
                formatter={(v: number, name) => [`${formatNumber(v, 2)} kg`, name]}
                contentStyle={{
                  backgroundColor: "hsl(var(--popover))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: 12,
                  fontSize: 12,
                }}
                itemStyle={{ color: "hsl(var(--popover-foreground))" }}
              />
              <Legend
                verticalAlign="top"
                align="left"
                height={32}
                formatter={(name) => <span className="text-xs text-muted-foreground">{name}</span>}
              />
              {/* Pesate singole come contesto in grigio, tendenza in evidenza. */}
              <Line
                name="Peso giornaliero"
                dataKey="weight"
                stroke="hsl(var(--muted-foreground))"
                strokeWidth={1}
                strokeDasharray="3 3"
                dot={{ r: 2.5, strokeWidth: 0, fill: "hsl(var(--muted-foreground))" }}
                connectNulls
                isAnimationActive={false}
              />
              <Line
                name="Media mobile 7 giorni"
                type="monotone"
                dataKey="average"
                stroke="hsl(var(--chart-1))"
                strokeWidth={2}
                dot={false}
                connectNulls
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
