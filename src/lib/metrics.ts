import type { CheckIn } from "@/lib/checkins";
import { addDays } from "@/lib/dates";

type Key = Exclude<keyof CheckIn, "checkin_date" | "shared">;
export type Metric = { key: Key; label: string; unit: string; digits: number };

export const METRIC_DAYS = 30;
/** Le prime tre si mostrano sempre; le altre solo se l'atleta le registra. */
export const METRICS: Metric[] = [
  { key: "weight_kg", label: "Peso", unit: "kg", digits: 1 },
  { key: "steps", label: "Passi", unit: "", digits: 0 },
  { key: "sleep_hours", label: "Sonno", unit: "h", digits: 1 },
  { key: "sleep_quality", label: "Qualità del sonno", unit: "", digits: 1 },
  { key: "energy_level", label: "Energia", unit: "", digits: 1 },
  { key: "soreness_level", label: "Dolori muscolari", unit: "", digits: 1 },
  { key: "resting_hr", label: "Battito a riposo", unit: "bpm", digits: 0 },
  { key: "hrv_ms", label: "HRV", unit: "ms", digits: 0 },
];
const ALWAYS = 3;

export type MetricPoint = { day: string; value: number };
export type MetricSummary = Metric & {
  latest: MetricPoint | null;
  /** Media degli ultimi 7 giorni meno quella dei 7 precedenti; null se una delle due manca. */
  change: number | null;
  points: MetricPoint[];
};

const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

export function summarize(rows: CheckIn[], today: string): MetricSummary[] {
  const past = rows.filter((r) => r.checkin_date <= today).sort((a, b) => (a.checkin_date < b.checkin_date ? -1 : 1));
  return METRICS.map((metric) => {
    const points = past.flatMap((r) => {
      const value = r[metric.key];
      return value === null ? [] : [{ day: r.checkin_date, value }];
    });
    const week = (end: string) => {
      const start = addDays(end, -6);
      return mean(points.filter((p) => p.day >= start && p.day <= end).map((p) => p.value));
    };
    const current = week(today);
    const previous = week(addDays(today, -7));
    return {
      ...metric,
      points,
      latest: points[points.length - 1] ?? null,
      change: current === null || previous === null ? null : current - previous,
    };
  }).filter((m, i) => i < ALWAYS || m.points.length > 0);
}
