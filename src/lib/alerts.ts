import { addDays, formatDate } from "@/lib/dates";
import { formatNumber } from "@/lib/numbers";
import type { RosterCheckIn, RosterPlan } from "@/lib/roster";
import { weeklyChange } from "@/lib/weight";

export type Alert = { athleteId: string; name: string; message: string };

// Soglie di attenzione scelte per l'app: sono promemoria, non indicazioni cliniche.
export const ALERT_RULES = {
  silentDays: 7,
  recentDays: 2,
  highSoreness: 8,
  lowEnergy: 3,
  shortSleep: 5,
  weeklyWeightPct: 1.5,
  expiringDays: 7,
};

/** Segnalazioni ricavate dai check-in condivisi e dai piani del professionista. */
export function buildAlerts(
  athletes: { id: string; name: string }[],
  checkIns: RosterCheckIn[],
  plans: RosterPlan[],
  today: string,
  planName: string,
): Alert[] {
  const R = ALERT_RULES;
  return athletes.flatMap(({ id, name }) => {
    const messages: string[] = [];
    const own = checkIns
      .filter((c) => c.athlete_id === id && c.checkin_date <= today)
      .sort((a, b) => b.checkin_date.localeCompare(a.checkin_date));
    const last = own[0];

    if (!last || last.checkin_date <= addDays(today, -R.silentDays)) {
      messages.push(`Nessun check-in condiviso negli ultimi ${R.silentDays} giorni`);
    } else if (last.checkin_date > addDays(today, -R.recentDays)) {
      if (last.soreness_level !== null && last.soreness_level >= R.highSoreness)
        messages.push(`Fatica alta: ${last.soreness_level}/10`);
      if (last.energy_level !== null && last.energy_level <= R.lowEnergy)
        messages.push(`Energia bassa: ${last.energy_level}/10`);
      if (last.sleep_hours !== null && last.sleep_hours < R.shortSleep)
        messages.push(`Poco sonno: ${formatNumber(last.sleep_hours)} ore`);
    }

    const change = weeklyChange(own, today);
    const weight = own.find((c) => c.weight_kg !== null)?.weight_kg;
    if (change !== null && weight && (Math.abs(change) / weight) * 100 >= R.weeklyWeightPct)
      messages.push(`Peso ${change > 0 ? "+" : ""}${formatNumber(change)} kg in una settimana`);

    const active = plans.filter((p) => p.athlete_id === id && p.status === "active");
    if (!active.length) messages.push(`Nessun ${planName} attivo`);
    for (const p of active) {
      if (p.end_date && p.end_date < today) messages.push(`"${p.title}" è scaduto il ${formatDate(p.end_date)}`);
      else if (p.end_date && p.end_date <= addDays(today, R.expiringDays))
        messages.push(`"${p.title}" scade il ${formatDate(p.end_date)}`);
    }
    return messages.map((message) => ({ athleteId: id, name, message }));
  });
}
