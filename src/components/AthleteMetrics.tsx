import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToday } from "@/hooks/useToday";
import { checkInsKey, fetchCheckIns } from "@/lib/checkins";
import { addDays, formatDate } from "@/lib/dates";
import { METRIC_DAYS, summarize, type MetricSummary } from "@/lib/metrics";
import { formatNumber } from "@/lib/numbers";

const WIDTH = 120;
const HEIGHT = 36;
const PAD = 5;
const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;

/** Andamento degli ultimi 30 giorni. I giorni saltati restano vuoti sull'asse del tempo. */
function Sparkline({ metric: { label, points, digits, unit }, from }: { metric: MetricSummary; from: string }) {
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const range = Math.max(...values) - min;
  const x = (day: string) => PAD + ((dayNumber(day) - dayNumber(from)) / (METRIC_DAYS - 1)) * (WIDTH - 2 * PAD);
  const y = (value: number) => (range ? HEIGHT - PAD - ((value - min) / range) * (HEIGHT - 2 * PAD) : HEIGHT / 2);
  const last = points[points.length - 1];
  const say = (n: number) => `${formatNumber(n, digits)} ${unit}`.trim();
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="h-9 w-full max-w-40 overflow-visible text-primary"
      role="img"
      aria-label={`${label}, ultimi ${METRIC_DAYS} giorni: da ${say(min)} a ${say(min + range)}`}
    >
      <polyline
        points={points.map((p) => `${x(p.day)},${y(p.value)}`).join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={x(last.day)} cy={y(last.value)} r={4} fill="currentColor" stroke="hsl(var(--card))" strokeWidth={2} />
      {points.map((p) => (
        <rect key={p.day} x={x(p.day) - 2} y={0} width={4} height={HEIGHT} fill="transparent">
          <title>{`${formatDate(p.day, "d MMM")}: ${say(p.value)}`}</title>
        </rect>
      ))}
    </svg>
  );
}

function Trend({ metric: { change, digits, unit } }: { metric: MetricSummary }) {
  if (change === null) return <>Tendenza non ancora disponibile</>;
  const text = formatNumber(Math.abs(change), digits);
  if (Number(Math.abs(change).toFixed(digits)) === 0) return <>Stabile sui 7 giorni</>;
  return <>{change > 0 ? "▲ +" : "▼ -"}{text} {unit} sui 7 giorni</>;
}

/** Valore attuale, tendenza e mini-grafico delle metriche che l'atleta condivide. */
export function AthleteMetrics({ athleteId, onDetails }: { athleteId: string; onDetails: () => void }) {
  const today = useToday();
  const since = addDays(today, 1 - METRIC_DAYS);
  const { data, isPending, error } = useQuery({
    queryKey: [...checkInsKey(athleteId), since],
    queryFn: () => fetchCheckIns(athleteId, since),
  });
  return (
    <Card role="region" aria-label="Metriche" className="p-5 border-border/60">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-xl font-bold">Metriche</h2>
        <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={onDetails}>Vedi andamento</Button>
      </div>
      <p className="mt-0.5 mb-3 text-xs text-muted-foreground">
        Ultimi {METRIC_DAYS} giorni. La tendenza confronta la media degli ultimi 7 giorni con quella dei 7 precedenti.
      </p>
      {error ? (
        <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>
      ) : isPending ? (
        <Skeleton className="h-40" />
      ) : (
        <ul className="grid gap-x-6 sm:grid-cols-2 xl:grid-cols-1">
          {summarize(data, today).map((m) => (
            <li key={m.key} aria-label={m.label} className="grid grid-cols-[1fr_7.5rem] items-center gap-3 border-t border-border/60 py-3">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">{m.label}</p>
                {m.latest ? (
                  <>
                    <p className="font-display text-xl font-bold">
                      {formatNumber(m.latest.value, m.digits)} {m.unit}
                      {m.latest.day !== today && (
                        <span className="ml-2 font-sans text-xs font-normal text-muted-foreground">{formatDate(m.latest.day, "d MMM")}</span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums"><Trend metric={m} /></p>
                  </>
                ) : (
                  <p className="text-sm">Nessun dato condiviso</p>
                )}
              </div>
              {m.points.length > 1 && <Sparkline metric={m} from={since} />}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
