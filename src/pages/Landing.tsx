import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckInExample } from "@/components/landing/CheckInExample";
import { DietExample } from "@/components/landing/DietExample";
import { FloorLines } from "@/components/landing/FloorLines";
import { ALL_SPORTS, SPORTS, type SportExample } from "@/components/landing/sports";
import { DAY_LABELS } from "@/lib/plans";
import { PLANS, TRIAL_DAYS, type PlanId } from "@/lib/billing";
import "./landing.css";

const LONGEST = 90; // minuti: la barra più lunga della settimana

/** Chi scrive e chi legge: gli stessi limiti che applica il database. */
const ACCESS = [
  { what: "Scheda", coach: "La scrive e vede i risultati", nutritionist: "La legge", athlete: "La segue e registra ogni serie" },
  { what: "Piano alimentare", coach: "Legge quello attivo", nutritionist: "Lo scrive", athlete: "Vede giornata, settimana e spesa" },
  { what: "Check-in e misure", coach: "Vede quelli condivisi", nutritionist: "Vede quelli condivisi", athlete: "Li compila e sceglie se condividerli" },
  { what: "Note private", coach: "Vede solo le sue", nutritionist: "Vede solo le sue", athlete: "Non le vede" },
];

const EXTRAS = [
  ["Modelli", "Prepara una scheda o un piano una volta e riusali. Le schede si assegnano a più atleti insieme."],
  ["Calendario", "Allenamenti e appuntamenti insieme, da vedere anche in Google Calendar e Apple Calendar."],
  ["Incolla elenco", "Hai già gli esercizi in un file? Incolli il testo e Movera riconosce serie, ripetizioni e recupero."],
  ["Ricette e alimenti", "Il nutrizionista aggiunge i propri alimenti e le ricette, con i valori già calcolati."],
  ["Report", "Scarichi l'andamento degli atleti in PDF o CSV."],
  ["Anamnesi", "Allergie, farmaci e preferenze restano accanto al piano. Il coach non può leggerle."],
];

const FAQ = [
  ["Cosa succede dopo i 30 giorni di prova?", "Se non scegli un piano, l'account passa in sola lettura: vedi ancora tutto, ma per modificare schede e piani serve un abbonamento. Non paghi nulla in automatico, perché non ti chiediamo la carta."],
  ["Gli atleti pagano?", "No, per gli atleti Movera è gratis."],
  ["Posso usarlo se lavoro da solo?", "Sì. Coach e nutrizionista lavorano anche separatamente: l'atleta può collegarsi a uno dei due o a entrambi."],
  ["Il coach può scrivere il piano alimentare?", "No. Lo scrive solo il nutrizionista. Il coach legge il piano attivo, non le bozze."],
  ["Chi vede i dati dell'atleta?", "Solo il coach e il nutrizionista collegati all'atleta. Può sospendere la condivisione quando vuole."],
  ["Come disdico?", "Dalla pagina Abbonamento. Il piano resta attivo fino alla fine del periodo già pagato."],
];

const PLAN_TEXT: Record<PlanId, { desc: string; features: string[] }> = {
  starter: { desc: "Per chi inizia a seguire atleti", features: ["Fino a 15 atleti", "Tutte le funzioni"] },
  pro: { desc: "Per chi segue molti atleti", features: ["Atleti senza limite", "Tutte le funzioni"] },
  studio: { desc: "Per team e palestre", features: ["3 professionisti compresi", "39 € per ognuno in più, 29 € dall'undicesimo", "Atleti senza limite per ognuno"] },
};

/** Apre la pagina di accesso direttamente sulla registrazione. */
const SIGNUP = { tab: "signup" };

export default function Landing() {
  // Lo stesso sport vale per la settimana in apertura e per la seduta registrata.
  const [sport, setSport] = useState(SPORTS[0]);

  return (
    <div className="pista min-h-screen bg-background text-foreground">
      <header className="floor sticky top-0 z-40">
        <div className="container px-5 md:px-8 flex h-16 items-center justify-between gap-4">
          <Link to="/" className="wide text-xl">Movera</Link>
          <nav aria-label="Principale" className="flex items-center gap-4 md:gap-8 font-medium">
            {[["Allenamento", "#allenamento"], ["Nutrizione", "#nutrizione"], ["Prezzi", "#prezzi"], ["Domande", "#domande"]].map(([label, href]) => (
              <a key={href} href={href} className="hidden lg:inline hover:underline underline-offset-4">{label}</a>
            ))}
            <Link to="/auth" className="py-2 hover:underline underline-offset-4">Accedi</Link>
            <Link to="/auth" state={SIGNUP} className="btn btn-small btn-yellow">Crea account</Link>
          </nav>
        </div>
      </header>

      <main>
        <Hero sport={sport} onSport={setSport} />
        <LoggedSession sport={sport} onSport={setSport} />
        <Diet sport={sport} />

        <section className="container px-5 md:px-8 py-16 md:py-24">
          <h2 className="max-w-3xl">Al mattino sai già chi ha bisogno di te</h2>
          <p className="mt-5 mb-12 max-w-[36rem]">
            L'atleta compila il check-in dal telefono. La dashboard ti segnala poco sonno, fatica alta,
            schede in scadenza e chi non si fa sentire da una settimana.
          </p>
          <CheckInExample />
        </section>

        <SportList />
        <Access />
        <Extras />
        <Pricing />
        <Faq />
      </main>

      <footer className="floor">
        <div className="container px-5 md:px-8 py-16 md:py-20">
          <h2 className="max-w-2xl">Crea l'account e invita il primo atleta</h2>
          <p className="mt-4 max-w-xl">Gli basta un'email: quando accetta, lo ritrovi nel tuo elenco.</p>
          <Link to="/auth" state={SIGNUP} className="btn btn-yellow mt-8">Crea account gratis</Link>
          <div className="mt-16 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 text-base">
            <span>© {new Date().getFullYear()} Movera</span>
            <nav aria-label="Informazioni" className="flex flex-wrap gap-x-6 gap-y-2">
              {[["Privacy", "/privacy"], ["Termini", "/termini"], ["Cookie", "/cookie"], ["Contatti", "/contatti"]].map(([label, to]) => (
                <Link key={to} to={to} className="py-1 hover:underline underline-offset-4">{label}</Link>
              ))}
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}

type SportProps = { sport: SportExample; onSport: (sport: SportExample) => void };

function SportButtons({ sport, onSport, label }: SportProps & { label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {SPORTS.map((s) => (
        <button key={s.id} type="button" className="sport" aria-pressed={s.id === sport.id} onClick={() => onSport(s)}>
          {s.name}
        </button>
      ))}
    </div>
  );
}

/** Un pavimento da palestra: le linee dello sport scelto e sette corsie, una per giorno. */
function Hero({ sport, onSport }: SportProps) {
  return (
    <section className="floor overflow-hidden pb-12 md:pb-16">
      <div className="container px-5 md:px-8">
        <div className={`week pb-px ${sport.id === "running" ? "week-track" : ""}`}>
          <FloorLines sport={sport.id} />
          <div className="week-copy pt-10 md:pt-14 pb-7">
            <h1 className="max-w-[15ch]">Programma la settimana di ogni atleta</h1>
            <p className="mt-5 max-w-[34rem] text-lg">
              Il coach scrive le schede, il nutrizionista il piano alimentare.
              L'atleta li trova in Movera, dal telefono.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link to="/auth" state={SIGNUP} className="btn btn-yellow">Crea account gratis</Link>
              <span>{TRIAL_DAYS} giorni di prova, senza carta</span>
            </div>
            <div className="mt-10"><SportButtons sport={sport} onSport={onSport} label="Settimana d'esempio" /></div>
          </div>
          <ol key={sport.id} aria-label={`Settimana di ${sport.name}`}>
            {sport.days.map((s, i) => (
              <li key={DAY_LABELS[i]} className="lane">
                <span className="font-semibold">
                  <span className="md:hidden" aria-hidden>{DAY_LABELS[i].slice(0, 3)}</span>
                  <span className="sr-only md:not-sr-only">{DAY_LABELS[i]}</span>
                </span>
                {s ? (
                  <span
                    className={`session ${s.kind}`}
                    style={{ width: `${(s.min / LONGEST) * 100}%`, "--d": i } as React.CSSProperties}
                  >
                    <span>{s.label}</span>
                    <span>{s.min} min</span>
                  </span>
                ) : (
                  <span>Riposo</span>
                )}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/** Una seduta dello sport scelto: previsto e fatto, serie per serie. */
function LoggedSession({ sport, onSport }: SportProps) {
  const { title, detail, unit, planned, done } = sport.log;
  return (
    <section id="allenamento" className="scroll-mt-16 container px-5 md:px-8 py-16 md:py-24 grid gap-12 lg:grid-cols-[1fr_1.15fr]">
      <div>
        <h2>Tu scrivi la seduta, l'atleta registra com'è andata</h2>
        <p className="mt-5 max-w-[32rem]">
          Chili e ripetizioni in sala pesi, metri e tempo sulla slitta, ritmo in corsa e in vasca:
          ogni esercizio si misura come nel suo sport.
        </p>
        <p className="mt-4 mb-8 max-w-[32rem]">
          L'atleta segna ogni serie dal telefono. Tu ritrovi i suoi risultati nella scheda, sotto quello che avevi previsto.
        </p>
        <SportButtons sport={sport} onSport={onSport} label="Seduta d'esempio" />
      </div>
      <div className="log">
        <table className="w-full table-fixed text-left tabular-nums">
          <caption className="text-left mb-4">
            <span className="wide block text-xl">{title}</span>
            <span className="text-muted-foreground">{detail} Dati d'esempio.</span>
          </caption>
          <thead>
            <tr className="text-muted-foreground">
              <th scope="col" className="py-2 font-medium">{unit}</th>
              <th scope="col" className="py-2 font-medium">Previsto</th>
              <th scope="col" className="py-2 font-medium">Fatto</th>
            </tr>
          </thead>
          <tbody>
            {done.map((value, i) => (
              <tr key={i} className="border-t-2 border-border">
                <th scope="row" className="py-2.5 font-medium">{i + 1}</th>
                <td className="py-2.5">{planned}</td>
                <td className="py-2.5"><strong className="font-bold">{value}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Diet({ sport }: { sport: SportExample }) {
  return (
    <section id="nutrizione" className="ink scroll-mt-16">
      <div className="container px-5 md:px-8 py-16 md:py-24 grid gap-12 lg:grid-cols-[1fr_1.35fr]">
        <div>
          <h2>La dieta segue gli allenamenti in calendario</h2>
          <p className="mt-5 max-w-[32rem]">
            Il nutrizionista prepara una giornata ON e una OFF, con i sostituti degli alimenti principali.
            Nei giorni di allenamento l'atleta trova la prima, negli altri la seconda.
          </p>
          <p className="mt-4 max-w-[32rem]">La lista della spesa si compila da sola, con i grammi di tutta la settimana.</p>
          <Link to="/auth" state={SIGNUP} className="btn btn-yellow mt-8">Crea account gratis</Link>
        </div>
        <DietExample sport={sport} />
      </div>
    </section>
  );
}

function Access() {
  return (
    <section className="container px-5 md:px-8 py-16 md:py-24">
      <h2 className="max-w-3xl">Coach, nutrizionista e atleta: ognuno vede quello che gli serve</h2>
      <div className="mt-12">
        {ACCESS.map((a) => (
          <section key={a.what} className="access-row">
            <h3>{a.what}</h3>
            <dl>
              {[["Coach", a.coach], ["Nutrizionista", a.nutritionist], ["Atleta", a.athlete]].map(([who, can]) => (
                <div key={who}>
                  <dt className="text-muted-foreground">{who}</dt>
                  <dd className="font-medium">{can}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </section>
  );
}

function Extras() {
  return (
    <section style={{ background: "hsl(var(--primary-soft))" }}>
      <div className="container px-5 md:px-8 py-16 md:py-24 grid gap-12 lg:grid-cols-[1fr_2fr]">
        <h2>Meno lavoro da rifare ogni settimana</h2>
        <dl className="grid gap-x-12 gap-y-8 sm:grid-cols-2">
          {EXTRAS.map(([title, text]) => (
            <div key={title}>
              <dt className="wide text-xl">{title}</dt>
              <dd className="mt-2">{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section id="domande" className="scroll-mt-16 container px-5 md:px-8 pb-16 md:pb-24 grid gap-10 lg:grid-cols-[1fr_2fr]">
      <div>
        <h2>Domande frequenti</h2>
        <p className="mt-4">Ne hai un'altra? <Link to="/contatti" className="underline underline-offset-4 font-semibold">Scrivici</Link></p>
      </div>
      <div>
        {FAQ.map(([question, answer]) => (
          <details key={question} className="faq">
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function SportList() {
  return (
    <section style={{ background: "var(--yellow)", color: "var(--ink)" }}>
      <div className="container px-5 md:px-8 py-16 md:py-24">
        <h2>{ALL_SPORTS.length} sport già pronti da scegliere</h2>
        <p className="mt-4 max-w-[36rem]">Indica quelli che segui: gli atleti ti trovano in vetrina per sport e città, oppure tra chi lavora online.</p>
        <ul className="sport-list mt-10">
          {ALL_SPORTS.map((s) => <li key={s}>{s}</li>)}
        </ul>
      </div>
    </section>
  );
}

function Pricing() {
  return (
    <section id="prezzi" className="scroll-mt-16 container px-5 md:px-8 py-16 md:py-24">
      <h2>Provalo gratis per {TRIAL_DAYS} giorni</h2>
      <p className="mt-4 max-w-[36rem]">
        Senza carta. Poi scegli un piano e disdici quando vuoi. Prezzi IVA esclusa, per gli atleti è sempre gratis.
      </p>
      <div className="mt-12 grid gap-y-4 lg:grid-cols-3 lg:items-stretch">
        {PLANS.map((p) => {
          const main = p.id === "pro";
          const text = PLAN_TEXT[p.id];
          return (
            <section key={p.name} aria-label={`Piano ${p.name}`} className={`flex flex-col ${main ? "floor rounded-lg p-6 md:p-8 lg:-my-4 lg:py-12" : "py-6 md:py-8 lg:pr-8"} ${p.id === "studio" ? "lg:pl-8" : ""}`}>
              <h3>{p.name}</h3>
              <p className={main ? "" : "text-muted-foreground"}>{text.desc}</p>
              <p className="mt-5"><span className="wide text-4xl">{p.euro} €</span> al mese</p>
              <ul className="mt-6 space-y-2">
                {text.features.map((f) => <li key={f}>{f}</li>)}
              </ul>
              <div className="mt-auto pt-8">
                <Link to="/auth" state={SIGNUP} className={main ? "btn btn-yellow" : "btn"} aria-label={`Inizia la prova, piano ${p.name}`}>Inizia la prova</Link>
              </div>
            </section>
          );
        })}
      </div>
    </section>
  );
}
