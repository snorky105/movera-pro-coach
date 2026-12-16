import { useLayoutEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FloorLines } from "@/components/landing/FloorLines";
import { ALL_SPORTS, SPORTS, type SportExample } from "@/components/landing/sports";
import { DAY_LABELS } from "@/lib/plans";
import "./landing.css";

const LONGEST = 90; // minuti: la barra più lunga della settimana

const ROLES = [
  {
    title: "Se sei un coach",
    items: [
      "Scrivi schede con serie e carichi, oppure con distanza, tempo e ritmo.",
      "Salva i tuoi modelli e assegnali a più atleti insieme.",
      "Fissa appuntamenti e giorni di allenamento nello stesso calendario.",
      "Vedi subito chi ha bisogno di attenzione ed esporta i report in PDF o CSV.",
    ],
  },
  {
    title: "Se sei un nutrizionista",
    items: [
      "Prepara piani con calorie, macro e pasti giorno per giorno.",
      "Leggi il diario alimentare che l'atleta compila.",
      "Segui peso, misure e foto nel tempo.",
      "Tieni anamnesi e note private accanto al piano.",
    ],
  },
  {
    title: "Se sei un atleta",
    items: [
      "Apri il calendario e trovi la scheda di oggi.",
      "Registra serie, tempi, pasti e check-in del mattino.",
      "Se non hai un coach, crei le schede e scegli i giorni da solo.",
      "Decidi tu chi ti segue, e puoi sospendere la condivisione quando vuoi.",
    ],
  },
];

const PLANS = [
  {
    name: "Starter", price: "29", desc: "Per chi inizia a seguire atleti",
    features: ["Fino a 15 atleti", "Schede e progressi", "Inviti via email", "Profilo in vetrina", "Agenda appuntamenti"],
    soon: [], cta: "Crea account", to: "/auth",
  },
  {
    name: "Pro", price: "59", desc: "Per chi segue molti atleti",
    features: ["Atleti illimitati", "Schede, progressi e vetrina", "Report PDF e CSV"],
    soon: ["Messaggi con gli atleti", "Incassi dagli atleti"], cta: "Crea account", to: "/auth",
  },
  {
    name: "Studio", price: "129", desc: "Per team e palestre",
    features: ["Coach e nutrizionista sullo stesso atleta", "Registro delle attività"],
    soon: ["Gestione del team", "Calendario condiviso"], cta: "Contattaci", to: "/contatti",
  },
];

/** Apre la pagina di accesso direttamente sulla registrazione. */
const SIGNUP = { tab: "signup" };

export default function Landing() {
  // Sul nodo radice, così anche il banner dei cookie segue i colori della pagina.
  useLayoutEffect(() => {
    document.documentElement.classList.add("theme-pista");
    return () => document.documentElement.classList.remove("theme-pista");
  }, []);

  // Lo stesso sport vale per la settimana in apertura e per la seduta registrata.
  const [sport, setSport] = useState(SPORTS[0]);

  return (
    <div className="pista min-h-screen bg-background text-foreground">
      <header className="floor sticky top-0 z-40">
        <div className="container px-5 md:px-8 flex h-16 items-center justify-between gap-4">
          <Link to="/" className="wide text-xl">Movera</Link>
          <nav aria-label="Principale" className="flex items-center gap-5 md:gap-8 font-medium">
            <a href="#funzioni" className="hidden md:inline hover:underline underline-offset-4">Funzioni</a>
            <a href="#prezzi" className="hidden md:inline hover:underline underline-offset-4">Prezzi</a>
            <Link to="/auth" className="btn btn-small btn-yellow">Accedi</Link>
          </nav>
        </div>
      </header>

      <main>
        <Hero sport={sport} onSport={setSport} />
        <LoggedSession sport={sport} onSport={setSport} />
        <SportList />

        <section id="funzioni" className="scroll-mt-16">
          <div className="container px-5 md:px-8 py-16 md:py-24">
            <h2 className="max-w-3xl">Coach, nutrizionista e atleta lavorano sugli stessi dati</h2>
            <div className="mt-12 grid gap-12 lg:grid-cols-3">
              {ROLES.map((r) => (
                <section key={r.title}>
                  <h3>{r.title}</h3>
                  <ul className="mt-4 space-y-3 max-w-md">
                    {r.items.map((i) => <li key={i}>{i}</li>)}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        </section>

        <Pricing />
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
              Dal bodybuilding all'Hyrox, dalla corsa al calcio: Movera è il gestionale per coach di ogni sport,
              preparatori atletici e nutrizionisti.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link to="/auth" state={SIGNUP} className="btn btn-yellow">Crea account gratis</Link>
              <span>Nessuna carta richiesta</span>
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
    <section className="container px-5 md:px-8 py-16 md:py-24 grid gap-12 lg:grid-cols-[1fr_1.15fr]">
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

function SportList() {
  return (
    <section style={{ background: "var(--yellow)", color: "var(--ink)" }}>
      <div className="container px-5 md:px-8 py-16 md:py-24">
        <h2>{ALL_SPORTS.length} sport già pronti da scegliere</h2>
        <p className="mt-4 max-w-[36rem]">Indica quelli che segui: gli atleti ti trovano in vetrina per sport.</p>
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
      <h2>Oggi Movera è gratuito</h2>
      <p className="mt-4 max-w-[36rem]">
        Questi sono i piani previsti, IVA esclusa. Gli abbonamenti non sono ancora attivi.
      </p>
      <div className="mt-12 grid gap-y-4 lg:grid-cols-3 lg:items-stretch">
        {PLANS.map((p) => {
          const main = p.name === "Pro";
          return (
            <section key={p.name} aria-label={`Piano ${p.name}`} className={`flex flex-col ${main ? "floor rounded-lg p-6 md:p-8 lg:-my-4 lg:py-12" : "py-6 md:py-8 lg:pr-8"} ${p.name === "Studio" ? "lg:pl-8" : ""}`}>
              <h3>{p.name}</h3>
              <p className={main ? "" : "text-muted-foreground"}>{p.desc}</p>
              <p className="mt-5"><span className="wide text-4xl">{p.price} €</span> al mese</p>
              <ul className="mt-6 space-y-2">
                {p.features.map((f) => <li key={f}>{f}</li>)}
              </ul>
              {p.soon.length > 0 && (
                <p className={`mt-4 ${main ? "" : "text-muted-foreground"}`}>In arrivo: {p.soon.join(", ").toLowerCase()}.</p>
              )}
              <div className="mt-auto pt-8">
                <Link to={p.to} state={p.to === "/auth" ? SIGNUP : undefined} className={main ? "btn btn-yellow" : "btn"} aria-label={`${p.cta}, piano ${p.name}`}>{p.cta}</Link>
              </div>
            </section>
          );
        })}
      </div>
    </section>
  );
}
