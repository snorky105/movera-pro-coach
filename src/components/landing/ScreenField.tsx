import { useState } from "react";
import diet from "@/assets/landing/dieta.webp";
import progress from "@/assets/landing/progressi.webp";
import workout from "@/assets/landing/scheda.webp";
import week from "@/assets/landing/settimana.webp";

const SCREENS = [
  { name: "Dieta", src: diet, alt: "Il piano alimentare di Giulia: sette giorni, giornata ON da 1858 kcal, colazione con avena, yogurt e mirtilli." },
  { name: "Settimana", src: week, alt: "La giornata di Giulia: i prossimi sette giorni con gli allenamenti di spinta, gambe e trazione." },
  { name: "Scheda", src: workout, alt: "La scheda di Giulia: panca piana 4 x 6-8, i risultati dell'ultima volta e i campi per registrare ogni serie." },
  { name: "Progressi", src: progress, alt: "Quello che vede il coach: l'andamento del peso di Giulia, 59,1 kg, con la media mobile di 7 giorni." },
];

/** Quattro schermate vere dell'app con l'atleta demo. Quella scelta sta davanti alle altre. */
export function ScreenField() {
  const [active, setActive] = useState(1);
  return (
    <div className="field">
      <div className="field-stage">
        {SCREENS.map((s, i) => (
          <img
            key={s.name}
            src={s.src}
            alt={i === active ? s.alt : ""}
            width={720}
            height={1477}
            className="phone"
            data-front={i === active}
            style={{ "--p": i - active, "--away": Math.abs(i - active) } as React.CSSProperties}
            onClick={() => setActive(i)}
          />
        ))}
      </div>
      <div role="group" aria-label="Schermata dell'app" className="picker">
        {SCREENS.map((s, i) => (
          <button key={s.name} type="button" aria-pressed={i === active} onClick={() => setActive(i)}>{s.name}</button>
        ))}
      </div>
    </div>
  );
}
