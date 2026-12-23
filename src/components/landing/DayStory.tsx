import { useEffect, useRef, useState } from "react";
import checkin from "@/assets/landing/checkin.webp";
import diet from "@/assets/landing/dieta.webp";
import metrics from "@/assets/landing/metriche.webp";
import workout from "@/assets/landing/scheda.webp";

const STEPS = [
  {
    title: "Al mattino fa il check-in",
    text: "Sonno, energia, fatica e peso, dal telefono. Se dorme poco, il coach lo vede tra gli atleti da controllare.",
    src: checkin,
    alt: "Il check-in del mattino: peso, sonno, energia, fatica e passi.",
    note: <><strong>Da controllare</strong><span>Giulia, poco sonno: 4,5 ore</span></>,
  },
  {
    title: "Apre la scheda e si allena",
    text: "Trova gli esercizi scritti dal coach e i carichi dell'ultima volta. Registra ogni serie mentre la fa.",
    src: workout,
    alt: "La scheda di Giulia: panca piana 4 x 6-8, con i risultati dell'ultima volta e i campi per ogni serie.",
    note: <><strong>Panca piana, 45 kg</strong><span className="reps">{[7, 7, 6, 6].map((n, i) => <i key={i}>{n}</i>)}</span></>,
  },
  {
    title: "A tavola trova il piano giusto",
    text: "Oggi si allena, quindi vede la giornata ON scritta dal nutrizionista. Con i sostituti e la lista della spesa.",
    src: diet,
    alt: "Il piano alimentare di Giulia: giornata ON da 1858 kcal, con la colazione.",
    note: <><strong>Giornata ON</strong><span>1858 kcal, giorno di allenamento</span></>,
  },
  {
    title: "Tu vedi come sta andando",
    text: "Peso, sonno e allenamenti nella stessa pagina. Il coach legge anche la dieta, ma a scriverla è solo il nutrizionista.",
    src: metrics,
    alt: "Le metriche di Giulia viste dal coach: peso 59,1 kg, 9360 passi, 4,5 ore di sonno.",
    note: <><strong>Sonno in calo</strong><span>2 ore in meno sui 7 giorni</span></>,
  },
];

/** La giornata di un'atleta: il telefono resta fermo, lo scorrimento cambia la schermata. */
export function DayStory() {
  const [active, setActive] = useState(0);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (!list.current || typeof IntersectionObserver === "undefined") return;
    // Sul telefono il testo passa sotto lo schermo fisso: la riga che decide il passo è più in basso.
    const narrow = window.matchMedia("(max-width: 899px)").matches;
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(Number((e.target as HTMLElement).dataset.step))),
      { rootMargin: narrow ? "-78% 0px -21% 0px" : "-50% 0px -49% 0px" },
    );
    for (const step of list.current.children) observer.observe(step);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="story">
      <div className="story-stage">
        <div className="story-phone">
          {STEPS.map((s, i) => (
            <img
              key={s.title}
              src={s.src}
              alt={i === active ? s.alt : ""}
              width={720}
              height={1477}
              style={{ transform: `translateX(${Math.sign(i - active) * 100}%)` }}
            />
          ))}
        </div>
        <div key={active} className="story-note" data-side={active % 2 ? "left" : "right"} aria-hidden>{STEPS[active].note}</div>
      </div>
      <ol ref={list}>
        {STEPS.map((s, i) => (
          <li key={s.title} data-step={i} data-active={i === active}>
            <h3>{s.title}</h3>
            <p>{s.text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
