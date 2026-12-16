import { addDays } from "@/lib/dates";

export type WeighIn = { checkin_date: string; weight_kg: number | null };
export type WeightPoint = { day: string; weight: number | null; average: number | null };

const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

/**
 * Un punto per ogni giorno di calendario tra `from` e `to`. La media mobile copre i
 * 7 giorni che finiscono in quel giorno e usa le sole pesate presenti: i giorni
 * saltati non valgono zero e non allungano la finestra.
 */
export function weightSeries(rows: WeighIn[], from: string, to: string): WeightPoint[] {
  const byDay = new Map(rows.map((r) => [r.checkin_date, r.weight_kg]));
  const points: WeightPoint[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const week = Array.from({ length: 7 }, (_, i) => byDay.get(addDays(day, -i)));
    points.push({
      day,
      weight: byDay.get(day) ?? null,
      average: mean(week.filter((w): w is number => w != null)),
    });
  }
  return points;
}

/** Media degli ultimi 7 giorni meno quella dei 7 precedenti; null se una delle due manca. */
export function weeklyChange(rows: WeighIn[], today: string): number | null {
  const avg = (end: string) => weightSeries(rows, end, end)[0].average;
  const current = avg(today);
  const previous = avg(addDays(today, -7));
  return current === null || previous === null ? null : current - previous;
}
