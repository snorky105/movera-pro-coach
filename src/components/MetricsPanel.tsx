import { useQuery } from "@tanstack/react-query";
import { ProgressPhotos } from "@/components/ProgressPhotos";
import { WeightTrend } from "@/components/WeightTrend";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToday } from "@/hooks/useToday";
import { supabase } from "@/integrations/supabase/client";
import { checkInsKey, fetchCheckIns } from "@/lib/checkins";
import { addDays, formatDate } from "@/lib/dates";
import { formatNumber } from "@/lib/numbers";
import { unwrap } from "@/lib/query";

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

const MEASURES = [
  ["weight_kg", "Peso (kg)"],
  ["body_fat_pct", "Massa grassa (%)"],
  ["muscle_mass_kg", "Massa muscolare (kg)"],
  ["chest_cm", "Petto (cm)"],
  ["waist_cm", "Vita (cm)"],
  ["hips_cm", "Fianchi (cm)"],
  ["arm_cm", "Braccio (cm)"],
  ["thigh_cm", "Coscia (cm)"],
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
  const measures = useQuery({
    queryKey: ["measurements", athleteId],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("body_measurements")
          .select("id, measured_at, weight_kg, body_fat_pct, muscle_mass_kg, chest_cm, waist_cm, hips_cm, arm_cm, thigh_cm")
          .eq("athlete_id", athleteId)
          .order("measured_at", { ascending: false })
          .limit(10),
      ),
  });

  return (
    <div className="space-y-6">
      <WeightTrend athleteId={athleteId} />
      <Card className="p-6 border-border/60">
        <h2 className="font-display text-xl font-semibold mb-4">Check-in degli ultimi 30 giorni</h2>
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
      {measures.error && <p className="text-sm text-destructive">Errore misure: {measures.error.message}</p>}
      {!!measures.data?.length && (
        <Card className="p-6 border-border/60">
          <h2 className="font-display text-xl font-semibold mb-4">Misure corporee</h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                {MEASURES.map(([k, label]) => <TableHead key={k} className="text-right">{label}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {measures.data.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap">{formatDate(r.measured_at)}</TableCell>
                  {MEASURES.map(([k]) => (
                    <TableCell key={k} className="text-right tabular-nums">{cell(r[k])}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      <ProgressPhotos athleteId={athleteId} editable={own} />
    </div>
  );
}
