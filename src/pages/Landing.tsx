import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { DayStory } from "@/components/landing/DayStory";
import { ScreenField } from "@/components/landing/ScreenField";
import { ALL_SPORTS, SPORTS } from "@/components/landing/sports";
import { SportStrip } from "@/components/landing/SportStrip";
import { WeekExample } from "@/components/landing/WeekExample";
import { PLANS, STUDIO, TRIAL_DAYS, YEAR_MONTHS, type PlanId } from "@/lib/billing";
import "./landing.css";

/** Apre la pagina di accesso direttamente sulla registrazione. */
const SIGNUP = { tab: "signup" };

const PLAN_TEXT: Record<PlanId, string> = {
  starter: "Un professionista, fino a 15 atleti",
  plus: "Un professionista, fino a 50 atleti",
  pro: "Un professionista, atleti senza limite",
  studio: `${STUDIO.included} professionisti, atleti senza limite. Ogni collega in più costa ${STUDIO.extra} €, ${STUDIO.discounted} € dall'undicesimo`,
};

const TOOLS = [
  ["Modelli", "Una scheda scritta una volta, assegnata a più atleti insieme."],
  ["Mesocicli e macrocicli", "Decidi le serie di ogni settimana. L'atleta le trova già ridotte o aumentate nella scheda."],
  ["Volumi", "Serie per muscolo, previste e fatte. Scegli tu quanto contano i muscoli secondari."],
  ["Il tuo marchio", "Nome, logo e colore tuoi nell'app dell'atleta e sui PDF, in tutti i piani."],
  ["Calendario", "Allenamenti e appuntamenti anche in Google e Apple Calendar."],
  ["Incolla elenco", "Incolli gli esercizi, Movera riconosce serie, ripetizioni e recupero."],
  ["Report", "L'andamento degli atleti in PDF o CSV."],
];

const FAQ = [
  ["Cosa succede dopo i 30 giorni di prova?", "Se non scegli un piano, l'account passa in sola lettura: vedi ancora tutto, ma per modificare schede e piani serve un abbonamento. Non paghi nulla in automatico, perché non ti chiediamo la carta."],
  ["Posso usarlo se lavoro da solo?", "Sì. Coach e nutrizionista lavorano anche separatamente: l'atleta può collegarsi a uno dei due o a entrambi."],
  ["Chi vede i dati dell'atleta?", "Solo il coach e il nutrizionista collegati all'atleta, che può sospendere la condivisione quando vuole."],
  ["Come disdico?", "Dalla pagina Abbonamento. Il piano resta attivo fino alla fine del periodo già pagato."],
];

export default function Landing() {
  const [sport, setSport] = useState(SPORTS[0]);
  const root = useRef<HTMLDivElement>(null);

  // I blocchi con data-reveal entrano una volta sola. Senza osservatore restano semplicemente visibili.
  useEffect(() => {
    const page = root.current;
    if (!page || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return;
        (e.target as HTMLElement).dataset.reveal = "in";
        observer.unobserve(e.target);
      }),
      { rootMargin: "0px 0px -12% 0px" },
    );
    page.classList.add("reveals");
    page.querySelectorAll("[data-reveal]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={root} className="pista">
      <a href="#contenuto" className="skip">Vai al contenuto</a>
      <header className="top">
        <Link to="/" className="brand">Movera</Link>
        <nav aria-label="Principale">
          {[["Come funziona", "#giornata"], ["Prezzi", "#prezzi"], ["Domande", "#domande"]].map(([label, href]) => (
            <a key={href} href={href} className="top-section">{label}</a>
          ))}
          <Link to="/auth">Accedi</Link>
          <Link to="/auth" state={SIGNUP} className="btn btn-small">Crea account</Link>
        </nav>
      </header>

      <main id="contenuto" tabIndex={-1}>
        <section className="hero">
          <h1>Allenamento e dieta dei tuoi atleti in un'app sola</h1>
          <div className="hero-start">
            <p>Movera è il gestionale per coach e nutrizionisti che seguono la stessa persona.</p>
            <Link to="/auth" state={SIGNUP} className="btn">Crea account gratis</Link>
            <p className="hero-terms">{TRIAL_DAYS} giorni di prova, senza carta</p>
          </div>
          <ScreenField />
        </section>

        <section id="giornata" className="day">
          <h2 data-reveal="">Una giornata di Giulia, vista da chi la segue</h2>
          <DayStory />
          <p className="day-credit">Giulia è un'atleta d'esempio. Le schermate sono quelle di Movera.</p>
        </section>

        <section id="settimana" className="week">
          <div className="week-copy" data-reveal="">
            <h2>Se cambia l'allenamento, cambia anche il piatto</h2>
            <p>
              Movera guarda il calendario e mostra la giornata ON o OFF. Cambia sport o tocca un giorno. Dati d'esempio.
            </p>
          </div>
          <WeekExample sport={sport} onSport={setSport} />
        </section>

        <section className="sports">
          <h2 data-reveal="">{ALL_SPORTS.length} sport, un solo modo di lavorare</h2>
          <SportStrip />
          <dl>
            {TOOLS.map(([name, text]) => <div key={name} data-reveal=""><dt>{name}</dt><dd>{text}</dd></div>)}
          </dl>
        </section>

        <section id="prezzi" className="prices">
          <div data-reveal="">
            <h2>Provalo {TRIAL_DAYS} giorni, poi decidi</h2>
            <p>Tutte le funzioni in ogni piano. Prezzi al mese, IVA esclusa. Se paghi un anno, {12 - YEAR_MONTHS} mesi sono gratis. Per gli atleti Movera non costa nulla.</p>
          </div>
          <ul>
            {PLANS.map((p) => (
              <li key={p.id} data-reveal="">
                <h3>{p.name}</h3>
                <p className="price">{p.euro} €</p>
                <p>{PLAN_TEXT[p.id]}</p>
              </li>
            ))}
          </ul>
          <p className="prices-start">
            <Link to="/auth" state={SIGNUP} className="btn btn-dark">Inizia la prova</Link>
            <span>Il piano lo scegli alla fine, senza carta adesso.</span>
          </p>
        </section>

        <section id="domande" className="questions">
          <h2 data-reveal="">Prima di iniziare</h2>
          <div>
            {FAQ.map(([question, answer]) => (
              <details key={question}><summary>{question}</summary><p>{answer}</p></details>
            ))}
            <p>Hai un'altra domanda? <Link to="/contatti">Scrivici</Link></p>
          </div>
        </section>
      </main>

      <footer className="end">
        <h2 data-reveal="">Invita il primo atleta. Basta la sua email</h2>
        <Link to="/auth" state={SIGNUP} className="btn">Crea account gratis</Link>
        <div>
          <span>© {new Date().getFullYear()} Movera</span>
          <nav aria-label="Informazioni">
            {[["Privacy", "/privacy"], ["Termini", "/termini"], ["Cookie", "/cookie"], ["Contatti", "/contatti"]].map(([label, to]) => (
              <Link key={to} to={to}>{label}</Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
