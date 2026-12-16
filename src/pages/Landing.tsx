import { Link } from "react-router-dom";
import {
  ArrowRight,
  Dumbbell,
  Apple,
  LineChart,
  CalendarDays,
  Users,
  Sparkles,
  Check,
  Clock,
  Zap,
  ShieldCheck,
  Activity,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const modules = [
  {
    icon: Dumbbell,
    title: "Schede allenamento",
    desc: "Serie e carichi per la forza; distanza, tempo e ritmo per corsa, nuoto e bici. Salva i tuoi modelli e assegnali a più atleti insieme.",
  },
  {
    icon: Apple,
    title: "Piani nutrizionali",
    desc: "Obiettivi calorici, macro e pasti giorno per giorno, scritti dal nutrizionista e sempre sotto mano per l'atleta.",
  },
  {
    icon: LineChart,
    title: "Progressi e misure",
    desc: "Peso, composizione corporea, circonferenze, check-in e foto. Grafici chiari per ogni atleta.",
  },
  {
    icon: CalendarDays,
    title: "Calendario",
    desc: "Allenamenti svolti, check-in, misure e scadenze dei piani dei tuoi atleti, mese per mese.",
  },
];

const features = [
  { icon: Zap, title: "Parti subito", desc: "Invita gli atleti con la loro email: li ritrovi collegati appena accettano." },
  { icon: ShieldCheck, title: "Dati sotto controllo", desc: "Ogni atleta decide chi vede i suoi dati e può revocare l'accesso in ogni momento." },
  { icon: Activity, title: "Chi ha bisogno di te", desc: "La dashboard ti segnala gli atleti che richiedono attenzione." },
];

const plans = [
  {
    name: "Starter",
    price: "29",
    desc: "Per coach in crescita",
    features: ["Fino a 15 atleti", "Schede e progressi", "Inviti via email", "Profilo in vetrina"],
    soon: ["Agenda appuntamenti"],
    cta: "Inizia gratis",
    highlight: false,
  },
  {
    name: "Pro",
    price: "59",
    desc: "Lo standard dei professionisti",
    features: [
      "Atleti illimitati",
      "Schede, progressi e vetrina",
      "Report PDF e CSV",
    ],
    soon: ["Messaggi con gli atleti", "Incassi dagli atleti"],
    cta: "Inizia gratis",
    highlight: true,
  },
  {
    name: "Studio",
    price: "129",
    desc: "Per team e palestre",
    features: [
      "Coach e nutrizionista sullo stesso atleta",
      "Registro delle attività",
    ],
    soon: ["Gestione del team", "Calendario condiviso"],
    cta: "Parla con noi",
    highlight: false,
  },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* NAV */}
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/70 backdrop-blur-xl">
        <div className="container flex h-16 items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="h-9 w-9 rounded-xl bg-gradient-primary flex items-center justify-center shadow-soft transition-base group-hover:scale-105">
              <span className="font-display text-primary-foreground text-lg font-semibold leading-none">
                M
              </span>
            </div>
            <span className="font-display text-xl font-semibold tracking-tight">Movera</span>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm text-muted-foreground">
            <a href="#moduli" className="hover:text-foreground transition-base">Moduli</a>
            <a href="#features" className="hover:text-foreground transition-base">Funzionalità</a>
            <a href="#prezzi" className="hover:text-foreground transition-base">Prezzi</a>
          </nav>

          <div className="flex items-center gap-2">
            <Button asChild size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground">
              <Link to="/auth">
                Accedi <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-hero pointer-events-none" />
        <div
          className="absolute -top-40 -left-40 h-[500px] w-[500px] rounded-full opacity-30 blur-3xl pointer-events-none"
          style={{ background: "hsl(var(--primary))" }}
        />
        <div
          className="absolute -bottom-40 -right-40 h-[500px] w-[500px] rounded-full opacity-25 blur-3xl pointer-events-none"
          style={{ background: "hsl(var(--accent))" }}
        />

        <div className="container relative py-24 md:py-32">
          <div className="max-w-3xl mx-auto text-center space-y-7 animate-fade-in-up">
            <Badge
              variant="outline"
              className="bg-card/60 backdrop-blur border-primary/30 text-primary px-3 py-1 gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Il sistema operativo dei coach moderni
            </Badge>

            <h1 className="font-display text-5xl md:text-7xl font-semibold tracking-tight leading-[1.05] text-balance">
              Allena, nutri, fai{" "}
              <span
                style={{
                  backgroundImage: "linear-gradient(135deg, hsl(78 95% 58%), hsl(160 85% 50%))",
                  WebkitBackgroundClip: "text",
                  backgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  color: "transparent",
                }}
              >
                crescere
              </span>{" "}
              i tuoi atleti.
            </h1>

            <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto text-balance">
              Movera è il gestionale per coach di ogni sport, preparatori atletici e nutrizionisti.
              Schede, piani alimentari, progressi e calendario in un unico posto.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Button
                asChild
                size="lg"
                className="bg-primary hover:bg-primary/90 text-primary-foreground ring-glow h-12 px-7 text-base"
              >
                <Link to="/auth">
                  Inizia gratis <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="h-12 px-7 text-base border-border/80 bg-card/40 backdrop-blur"
              >
                <a href="#moduli">Scopri i moduli</a>
              </Button>
            </div>

            <p className="text-xs text-muted-foreground pt-2">
              Registrazione gratuita, nessuna carta richiesta
            </p>
          </div>

          {/* HERO MOCK */}
          <div className="relative mt-20 max-w-5xl mx-auto animate-fade-in-up">
            <div className="absolute -inset-6 bg-gradient-primary opacity-20 blur-3xl rounded-[2rem]" />
            <Card className="relative overflow-hidden border-border/60 bg-card/80 backdrop-blur shadow-elevated rounded-2xl">
              <div className="grid grid-cols-12 gap-4 p-6">
                <div className="col-span-12 md:col-span-4 space-y-3">
                  <div className="h-3 w-16 rounded-full bg-muted" />
                  <div className="h-8 w-32 rounded-lg bg-gradient-primary" />
                  <div className="h-2 w-24 rounded-full bg-muted/60" />
                  <div className="space-y-2 pt-4">
                    {[Users, Dumbbell, Apple, LineChart].map((Icon, i) => (
                      <div
                        key={i}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${
                          i === 1 ? "bg-primary/10 text-primary" : "text-muted-foreground"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <div className="h-2 w-20 rounded-full bg-current opacity-40" />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="col-span-12 md:col-span-8 space-y-4">
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { l: "Atleti", v: "42", c: "text-primary" },
                      { l: "Aderenza", v: "87%", c: "text-accent" },
                      { l: "Sessioni", v: "128", c: "text-foreground" },
                    ].map((s) => (
                      <div key={s.l} className="rounded-xl border border-border/60 bg-background/50 p-4">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                          {s.l}
                        </p>
                        <p className={`font-display text-2xl font-semibold ${s.c}`}>{s.v}</p>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-xl border border-border/60 bg-background/50 p-5 h-48 flex items-end gap-2">
                    {[40, 60, 35, 75, 55, 85, 70, 92, 65, 80, 95, 88].map((h, i) => (
                      <div
                        key={i}
                        className="flex-1 rounded-t-md bg-gradient-primary opacity-90"
                        style={{ height: `${h}%` }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* MODULI */}
      <section id="moduli" className="container py-24">
        <div className="max-w-2xl mb-14">
          <p className="text-xs uppercase tracking-[0.2em] text-accent font-medium mb-3">
            Moduli integrati
          </p>
          <h2 className="font-display text-4xl md:text-5xl font-semibold tracking-tight text-balance">
            Tutto quello che ti serve per gestire i tuoi atleti.
          </h2>
        </div>

        <div className="grid md:grid-cols-2 gap-5">
          {modules.map((m) => (
            <Card
              key={m.title}
              className="group p-7 border-border/60 bg-card/80 hover:border-primary/40 hover:shadow-card transition-base"
            >
              <div className="flex items-start gap-5">
                <div className="h-12 w-12 rounded-xl bg-primary-soft text-primary flex items-center justify-center shrink-0 group-hover:bg-primary group-hover:text-primary-foreground transition-base">
                  <m.icon className="h-6 w-6" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-display text-xl font-semibold">{m.title}</h3>
                  <p className="text-muted-foreground leading-relaxed">{m.desc}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className="border-y border-border/60 bg-card/30">
        <div className="container py-20 grid md:grid-cols-3 gap-8">
          {features.map((f) => (
            <div key={f.title} className="flex flex-col gap-3">
              <div className="h-10 w-10 rounded-lg bg-accent-soft text-accent flex items-center justify-center">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="font-display text-xl font-semibold">{f.title}</h3>
              <p className="text-muted-foreground">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* PRICING */}
      <section id="prezzi" className="container py-24">
        <div className="max-w-2xl mx-auto text-center mb-14 space-y-3">
          <p className="text-xs uppercase tracking-[0.2em] text-accent font-medium">Prezzi</p>
          <h2 className="font-display text-4xl md:text-5xl font-semibold tracking-tight text-balance">
            Oggi Movera è gratuito.
          </h2>
          <p className="text-muted-foreground">
            Questi sono i piani previsti, IVA esclusa: gli abbonamenti non sono ancora attivi.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-5 max-w-5xl mx-auto">
          {plans.map((p) => (
            <Card
              key={p.name}
              className={`p-7 flex flex-col gap-6 transition-base ${
                p.highlight
                  ? "border-primary/60 bg-card ring-glow relative"
                  : "border-border/60 bg-card/60 hover:border-border"
              }`}
            >
              {p.highlight && (
                <Badge className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground">
                  Consigliato
                </Badge>
              )}
              <div className="space-y-1">
                <h3 className="font-display text-2xl font-semibold">{p.name}</h3>
                <p className="text-sm text-muted-foreground">{p.desc}</p>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="font-display text-5xl font-semibold tracking-tight">€{p.price}</span>
                <span className="text-muted-foreground text-sm">/mese</span>
              </div>
              <ul className="space-y-2.5 flex-1">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-sm">
                    <Check className={`h-4 w-4 mt-0.5 shrink-0 ${p.highlight ? "text-primary" : "text-muted-foreground"}`} />
                    <span>{f}</span>
                  </li>
                ))}
                {p.soon.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-sm text-muted-foreground">
                    <Clock className="h-4 w-4 mt-0.5 shrink-0" />
                    <span>{f} (in arrivo)</span>
                  </li>
                ))}
              </ul>
              <Button
                asChild
                className={
                  p.highlight
                    ? "bg-primary hover:bg-primary/90 text-primary-foreground"
                    : "bg-secondary hover:bg-secondary/80 text-secondary-foreground"
                }
              >
                <Link to={p.name === "Studio" ? "/contatti" : "/auth"}>{p.cta}</Link>
              </Button>
            </Card>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="container pb-24">
        <Card className="relative overflow-hidden border-border/60 p-12 md:p-16 text-center bg-gradient-hero">
          <div
            className="absolute inset-0 opacity-30 blur-3xl pointer-events-none"
            style={{ background: "hsl(var(--primary))" }}
          />
          <div className="relative space-y-5 max-w-2xl mx-auto">
            <h2 className="font-display text-4xl md:text-5xl font-semibold tracking-tight text-balance">
              Pronto a portare il tuo coaching{" "}
              <span
                style={{
                  backgroundImage: "linear-gradient(135deg, hsl(78 95% 58%), hsl(160 85% 50%))",
                  WebkitBackgroundClip: "text",
                  backgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  color: "transparent",
                }}
              >
                al livello pro?
              </span>
            </h2>
            <p className="text-muted-foreground text-lg">
              Crea il tuo account e invita il primo atleta.
            </p>
            <Button
              asChild
              size="lg"
              className="bg-primary hover:bg-primary/90 text-primary-foreground ring-glow h-12 px-8 text-base mt-2"
            >
              <Link to="/auth">
                Apri la dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </Card>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-border/60">
        <div className="container py-10 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-lg bg-gradient-primary flex items-center justify-center">
              <span className="font-display text-primary-foreground text-sm font-semibold">M</span>
            </div>
            <span className="font-display text-foreground font-semibold">Movera</span>
            <span>· © {new Date().getFullYear()}</span>
          </div>
          <div className="flex items-center gap-6">
            <Link to="/privacy" className="hover:text-foreground transition-base">Privacy</Link>
            <Link to="/termini" className="hover:text-foreground transition-base">Termini</Link>
            <Link to="/cookie" className="hover:text-foreground transition-base">Cookie</Link>
            <Link to="/contatti" className="hover:text-foreground transition-base">Contatti</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
