import { useState } from "react";
import { Link } from "react-router-dom";
import athleteDiet from "@/assets/landing/atleta-dieta.webp";
import coachDiet from "@/assets/landing/coach-dieta.webp";
import metrics from "@/assets/landing/metriche.webp";
import { CheckInExample } from "@/components/landing/CheckInExample";
import { ScreenField } from "@/components/landing/ScreenField";
import { ALL_SPORTS, SPORTS } from "@/components/landing/sports";
import { WeekExample } from "@/components/landing/WeekExample";
import { PLANS, STUDIO, TRIAL_DAYS, type PlanId } from "@/lib/billing";
import "./landing.css";

/** Apre la pagina di accesso direttamente sulla registrazione. */
const SIGNUP = { tab: "signup" };

const PLAN_TEXT: Record<PlanId, string> = {
  starter: "Un professionista, fino a 15 atleti",
  pro: "Un professionista, atleti senza limite",
  studio: `${STUDIO.included} professionisti, atleti senza limite. Ogni collega in più costa ${STUDIO.extra} €, ${STUDIO.discounted} € dall'undicesimo`,
};

const TOOLS = [
  ["Modelli", "Prepari una scheda una volta e la assegni a più atleti insieme. Anche i piani alimentari si salvano come modello."],
  ["Calendario sul telefono", "Allenamenti e appuntamenti compaiono anche in Google Calendar e Apple Calendar."],
  ["Incolla elenco", "Incolli gli esercizi da un file di testo. Movera riconosce serie, ripetizioni e recupero."],
  ["Ricette e alimenti", "Il nutrizionista aggiunge i propri alimenti e le proprie ricette, con i valori calcolati."],
  ["Note e anamnesi", "Le note le legge solo chi le scrive. L'anamnesi non è visibile al coach."],
  ["Report", "Scarichi l'andamento degli atleti in PDF o CSV."],
];

const FAQ = [
  ["Cosa succede dopo i 30 giorni di prova?", "Se non scegli un piano, l'account passa in sola lettura: vedi ancora tutto, ma per modificare schede e piani serve un abbonamento. Non paghi nulla in automatico, perché non ti chiediamo la carta."],
  ["Posso usarlo se lavoro da solo?", "Sì. Coach e nutrizionista lavorano anche separatamente: l'atleta può collegarsi a uno dei due o a entrambi."],
  ["Chi vede i dati dell'atleta?", "Solo il coach e il nutrizionista collegati all'atleta, che può sospendere la condivisione quando vuole."],
  ["Come disdico?", "Dalla pagina Abbonamento. Il piano resta attivo fino alla fine del periodo già pagato."],
];

export default function Landing() {
  // Lo stesso sport vale per la settimana e per la seduta registrata.
  const [sport, setSport] = useState(SPORTS[0]);
  const { title, detail, unit, planned, done } = sport.log;

  return (
    <div className="pista">
      <a href="#contenuto" className="skip">Vai al contenuto</a>
      <header className="top">
        <Link to="/" className="brand">Movera</Link>
        <nav aria-label="Principale">
          {[["Come funziona", "#settimana"], ["Prezzi", "#prezzi"], ["Domande", "#domande"]].map(([label, href]) => (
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

        <section className="intro">
          <h2>Giulia ha un coach, un nutrizionista e un solo posto dove guardare</h2>
          <p>
            Il coach scrive la scheda. Il nutrizionista scrive il piano alimentare.
            Lei apre il telefono e trova la giornata pronta. Giulia è un'atleta d'esempio, le schermate sono quelle di Movera.
          </p>
        </section>

        <section id="settimana" className="week">
          <div className="week-copy">
            <h2>Se cambia l'allenamento, cambia anche il piatto</h2>
            <p>
              Il nutrizionista prepara una giornata ON e una OFF. Movera guarda il calendario e mostra quella giusta.
              Cambia sport o tocca un giorno per provare. Dati d'esempio.
            </p>
          </div>
          <WeekExample sport={sport} onSport={setSport} />
        </section>

        <section className="log">
          <h2>Ogni serie resta scritta, accanto a quella prevista</h2>
          <div className="log-table">
            <table>
              <caption><strong>{title}</strong> {detail}</caption>
              <thead>
                <tr><th scope="col">{unit}</th><th scope="col">Previsto</th><th scope="col">Fatto</th></tr>
              </thead>
              <tbody>
                {done.map((value, i) => (
                  <tr key={i}><th scope="row">{i + 1}</th><td>{planned}</td><td>{value === planned ? value : <mark>{value}</mark>}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>Chili e ripetizioni in sala, metri e tempo sulla slitta, ritmo in corsa e in vasca. L'esempio segue lo sport scelto sopra: {sport.name}.</p>
        </section>

        <section className="morning">
          <img src={metrics} alt="Le metriche di Giulia viste dal coach: peso 59,1 kg, 9360 passi, 4,5 ore di sonno, due ore in meno sui 7 giorni." width={840} height={1048} loading="lazy" />
          <div>
            <h2>Giulia ha dormito 4 ore e mezza. Lo sai prima di vederla</h2>
            <p>Lei compila il check-in al mattino. Se qualcosa non va, il suo nome compare tra quelli da controllare. Prova a spostare i valori.</p>
            <CheckInExample />
          </div>
        </section>

        <section className="views">
          <h2>Lo stesso piano, due permessi diversi</h2>
          <figure>
            <img src={coachDiet} alt="La scheda di Giulia vista dal coach, sulla sezione Nutrizione in sola lettura." width={840} height={1113} loading="lazy" />
            <figcaption><strong>Il coach legge.</strong> Vede il piano attivo dell'atleta, ma non può modificarlo.</figcaption>
          </figure>
          <figure>
            <img src={athleteDiet} alt="Il piano visto da Giulia: la settimana, la giornata di oggi e la lista della spesa." width={840} height={1113} loading="lazy" />
            <figcaption><strong>L'atleta segue.</strong> Trova i pasti di oggi, i sostituti e la spesa. Lo scrive solo il nutrizionista.</figcaption>
          </figure>
        </section>

        <section className="sports">
          <h2>{ALL_SPORTS.length} sport, scegli i tuoi</h2>
          <p className="sport-run">{ALL_SPORTS.join(", ")}.</p>
          <p>Indicali nel profilo: gli atleti ti trovano in vetrina per sport e città, oppure tra chi lavora online.</p>
        </section>

        <section className="tools">
          <h2>Il lavoro che non rifai ogni settimana</h2>
          <dl>
            {TOOLS.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}
          </dl>
        </section>

        <section id="prezzi" className="prices">
          <div>
            <h2>Provalo {TRIAL_DAYS} giorni, poi decidi</h2>
            <p>Tutte le funzioni in ogni piano. Prezzi al mese, IVA esclusa. Per gli atleti è gratis.</p>
          </div>
          <ul>
            {PLANS.map((p) => (
              <li key={p.id}>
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
          <h2>Prima di iniziare</h2>
          <div>
            {FAQ.map(([question, answer]) => (
              <details key={question}><summary>{question}</summary><p>{answer}</p></details>
            ))}
            <p>Hai un'altra domanda? <Link to="/contatti">Scrivici</Link></p>
          </div>
        </section>
      </main>

      <footer className="end">
        <h2>Invita il primo atleta. Basta la sua email</h2>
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
