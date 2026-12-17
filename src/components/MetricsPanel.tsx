import { useQuery } from "@tanstack/react-query";
import { BodyMeasurements } from "@/components/BodyMeasurements";
import { ProgressPhotos } from "@/components/ProgressPhotos";
import { TrainingProgress } from "@/components/TrainingProgress";
import { WeightTrend } from "@/components/WeightTrend";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToday } from "@/hooks/useToday";
import { checkInsKey, fetchCheckIns } from "@/lib/checkins";
import { addDays, formatDate } from "@/lib/dates";
import { formatNumber } from "@/lib/numbers";

const METRICS = [
  ["weight_kg", "Peso (kg)"],
  ["sleep_hours", "Sonno (h)"],
  ["sleep_quality", "Qualità sonno"],
  ["energy_level", "Energia"],
  ["soreness_level", "DOMS"],
  ["steps", "Passi"],
  ["resting_hr", "FC riposo"],
  ["hrv_ms", "HRV (ms)"],
] as const;

const cell = (n: number | null) => (n === null ? "-" : formatNumber(n, 2));

/**
 * Peso, metriche mattutine, misure e foto. L'RLS filtra le righe: i professionisti
 * ricevono solo quelle che l'atleta ha condiviso.
 */
export function MetricsPanel({ athleteId, own = false }: { athleteId: string; own?: boolean }) {
  const today = useToday();
  const since = addDays(today, -29);
  const checkIns = useQuery({
    queryKey: [...checkInsKey(athleteId), since],
    queryFn: () => fetchCheckIns(athleteId, since),
  });

  return (
    <div className="space-y-6">
      <WeightTrend athleteId={athleteId} />
      <TrainingProgress key={athleteId} athleteId={athleteId} />
      <Card className="p-6 border-border/60">
        <h2 className="font-display text-xl font-bold mb-4">Check-in degli ultimi 30 giorni</h2>
        {checkIns.error ? (
          <p className="text-sm text-destructive">Errore caricamento: {checkIns.error.message}</p>
        ) : checkIns.isPending ? (
          <Skeleton className="h-40" />
        ) : checkIns.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {own ? "Nessun check-in." : "Nessun check-in condiviso dall'atleta."}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                {METRICS.map(([k, label]) => <TableHead key={k} className="text-right">{label}</TableHead>)}
                {own && <TableHead>Condiviso</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {checkIns.data.map((r) => (
                <TableRow key={r.checkin_date}>
                  <TableCell className="whitespace-nowrap">{formatDate(r.checkin_date)}</TableCell>
                  {METRICS.map(([k]) => (
                    <TableCell key={k} className="text-right tabular-nums">{cell(r[k])}</TableCell>
                  ))}
                  {own && <TableCell>{r.shared ? "Sì" : "No"}</TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      <BodyMeasurements athleteId={athleteId} own={own} />
      <ProgressPhotos athleteId={athleteId} editable={own} />
    </div>
  );
}
