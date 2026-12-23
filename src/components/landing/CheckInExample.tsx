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
    <div className="checkin">
      <fieldset>
        <legend className="sr-only">Check-in di Giulia</legend>
        {FIELDS.map(({ key, label, text, ...range }) => (
          <label key={key}>
            <span>{label}</span>
            <span className="tabular-nums">{text(values[key])}</span>
            <input
              type="range"
              {...range}
              value={values[key]}
              aria-valuetext={text(values[key])}
              onChange={(e) => setValues({ ...values, [key]: Number(e.target.value) })}
            />
          </label>
        ))}
      </fieldset>
      <div className="alerts">
        <h3>Da controllare ({alerts.length})</h3>
        <ul aria-live="polite">
          {alerts.map((a) => (
            <li key={a.name + a.message.split(":")[0]}><strong>{a.name}</strong> <span>{a.message}</span></li>
          ))}
        </ul>
        <p>La dashboard del coach, dati d'esempio</p>
      </div>
    </div>
  );
}
