import { useState } from "react";
import { buildAlerts } from "@/lib/alerts";
import { formatNumber } from "@/lib/numbers";

const TODAY = "2027-01-11";
const FIELDS = [
  { key: "sleep_hours", label: "Sonno", min: 3, max: 10, step: 0.5, text: (n: number) => `${formatNumber(n)} ore` },
  { key: "energy_level", label: "Energia", min: 1, max: 10, step: 1, text: (n: number) => `${n}/10` },
  { key: "soreness_level", label: "Fatica", min: 1, max: 10, step: 1, text: (n: number) => `${n}/10` },
] as const;

/** Il check-in di un'atleta inventata e le segnalazioni che ne ricava la dashboard vera. */
export function CheckInExample() {
  const [values, setValues] = useState({ sleep_hours: 4.5, energy_level: 5, soreness_level: 8 });
  const alerts = buildAlerts(
    [{ id: "giulia", name: "Giulia" }, { id: "davide", name: "Davide" }],
    [
      { athlete_id: "giulia", checkin_date: TODAY, weight_kg: null, ...values },
      { athlete_id: "davide", checkin_date: "2027-01-02", weight_kg: null, sleep_hours: 7, energy_level: 7, soreness_level: 3 },
    ],
    ["giulia", "davide"].map((id) => ({
      id, athlete_id: id, title: "Forza", status: "active", owner: "professional", start_date: null, end_date: null,
    })),
    TODAY,
    "programma di allenamento",
  );

  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:gap-0">
      <fieldset className="lg:pr-12">
        <legend className="wide text-xl">Il check-in di Giulia</legend>
        <p className="text-muted-foreground">Sposta i valori, come farebbe lei al mattino.</p>
        <div className="mt-6 space-y-5">
          {FIELDS.map(({ key, label, text, ...range }) => (
            <label key={key} className="block">
              <span className="flex justify-between gap-4">
                <span className="font-semibold">{label}</span>
                <span className="tabular-nums">{text(values[key])}</span>
              </span>
              <input
                type="range"
                className="slider"
                {...range}
                value={values[key]}
                aria-valuetext={text(values[key])}
                onChange={(e) => setValues({ ...values, [key]: Number(e.target.value) })}
              />
            </label>
          ))}
        </div>
      </fieldset>
      <div className="floor alerts rounded-lg p-6 md:p-8">
        <h3>Da controllare ({alerts.length})</h3>
        <p>La dashboard del coach. Dati d'esempio.</p>
        <ul aria-live="polite" className="mt-5">
          {alerts.map((a) => (
            <li key={a.name + a.message.split(":")[0]} className="alert-row">
              <strong className="font-bold">{a.name}</strong>
              <span>{a.message}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
