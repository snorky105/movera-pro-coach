import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Apple, Users, Utensils, Droplets, ArrowRight, MessageSquare } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";

const macros = [
  { day: "Lun", proteine: 145, carbo: 220, grassi: 65 },
  { day: "Mar", proteine: 152, carbo: 200, grassi: 60 },
  { day: "Mer", proteine: 138, carbo: 240, grassi: 70 },
  { day: "Gio", proteine: 150, carbo: 210, grassi: 62 },
  { day: "Ven", proteine: 148, carbo: 230, grassi: 68 },
  { day: "Sab", proteine: 160, carbo: 260, grassi: 75 },
  { day: "Dom", proteine: 142, carbo: 215, grassi: 64 },
];

const checkins = [
  { time: "09:00", name: "Marco Bianchi", type: "Check-in settimanale", mode: "video" },
  { time: "11:30", name: "Giulia Rossi", type: "Revisione piano", mode: "in studio" },
  { time: "15:00", name: "Sara Moretti", type: "Prima visita", mode: "in studio" },
  { time: "17:30", name: "Davide Russo", type: "Misure plicometriche", mode: "in studio" },
];

const clients = [
  { name: "Marco Bianchi", goal: "Cut — 1900 kcal", adherence: 88, plan: "Iperproteico", initials: "MB" },
  { name: "Giulia Rossi", goal: "Recomp — 2100 kcal", adherence: 74, plan: "Bilanciato", initials: "GR" },
  { name: "Andrea Conti", goal: "Bulk — 2800 kcal", adherence: 91, plan: "Carb-cycling", initials: "AC" },
  { name: "Sara Moretti", goal: "Performance", adherence: 95, plan: "Pre-gara", initials: "SM" },
];

export function NutritionistDashboard({ greetingName }: { greetingName: string }) {
  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader
        eyebrow={`Buongiorno, ${greetingName}`}
        title="Dashboard Nutrizionista"
        description="Gestisci i piani alimentari, monitora aderenza e check-in dei tuoi assistiti."
      >
        <Button variant="outline" className="border-border">Nuovo piano</Button>
        <Button className="bg-primary hover:bg-primary/90">Nuovo check-in</Button>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard label="Assistiti attivi" value="28" delta={{ value: "+2", positive: true }} icon={Users} accent="primary" />
        <StatCard label="Piani attivi" value="31" delta={{ value: "+3", positive: true }} icon={Apple} accent="success" />
        <StatCard label="Check-in oggi" value="4" icon={Utensils} accent="accent" />
        <StatCard label="Aderenza media" value="86%" delta={{ value: "+3%", positive: true }} icon={Droplets} accent="primary" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        <Card className="lg:col-span-2 p-6 shadow-soft border-border/60">
          <div className="flex items-start justify-between mb-6">
            <div>
              <h3 className="font-display text-xl font-semibold text-foreground">Macro settimanali medie</h3>
              <p className="text-sm text-muted-foreground mt-0.5">Distribuzione assunta dagli assistiti (g)</p>
            </div>
            <Badge variant="secondary" className="bg-primary-soft text-primary border-0">7 giorni</Badge>
          </div>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={macros} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ backgroundColor: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: "12px", fontSize: "12px" }} />
                <Bar dataKey="proteine" stackId="a" fill="hsl(var(--primary))" radius={[0, 0, 0, 0]} />
                <Bar dataKey="carbo" stackId="a" fill="hsl(var(--accent))" radius={[0, 0, 0, 0]} />
                <Bar dataKey="grassi" stackId="a" fill="hsl(var(--muted-foreground))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-6 shadow-soft border-border/60">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display text-xl font-semibold text-foreground">Check-in di oggi</h3>
              <p className="text-sm text-muted-foreground mt-0.5">{checkins.length} appuntamenti</p>
            </div>
          </div>
          <div className="space-y-1">
            {checkins.map((s, i) => (
              <div key={i} className="flex items-start gap-3 p-2.5 -mx-2 rounded-lg hover:bg-muted/60 transition-base cursor-pointer">
                <div className="w-12 shrink-0 text-right">
                  <p className="text-sm font-semibold text-foreground tabular-nums">{s.time}</p>
                </div>
                <div className="w-px self-stretch bg-border mt-1" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{s.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{s.type}</p>
                </div>
              </div>
            ))}
          </div>
          <Button variant="ghost" className="w-full mt-4 text-primary hover:text-primary hover:bg-primary-soft">
            Tutti i check-in
            <ArrowRight className="h-4 w-4 ml-1" />
          </Button>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 p-6 shadow-soft border-border/60">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display text-xl font-semibold text-foreground">Aderenza ai piani</h3>
              <p className="text-sm text-muted-foreground mt-0.5">Ultimi 7 giorni — assistiti seguiti</p>
            </div>
            <Button variant="ghost" size="sm" className="text-primary">Vedi tutti</Button>
          </div>
          <div className="space-y-4">
            {clients.map((c) => (
              <div key={c.name} className="flex items-center gap-4 p-3 -mx-3 rounded-xl hover:bg-muted/50 transition-base cursor-pointer">
                <Avatar className="h-11 w-11">
                  <AvatarFallback className="bg-primary-soft text-primary font-medium text-sm">{c.initials}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-3 mb-1.5">
                    <p className="text-sm font-medium text-foreground truncate">{c.name}</p>
                    <span className="text-xs text-muted-foreground tabular-nums">{c.adherence}%</span>
                  </div>
                  <Progress value={c.adherence} className="h-1.5" />
                  <div className="flex items-center gap-3 mt-1.5">
                    <span className="text-xs text-muted-foreground">{c.goal}</span>
                    <span className="text-xs text-muted-foreground">•</span>
                    <span className="text-xs text-muted-foreground">{c.plan}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6 shadow-soft border-border/60 bg-gradient-soft">
          <div className="flex items-center gap-2 mb-4">
            <MessageSquare className="h-4 w-4 text-accent" />
            <h3 className="font-display text-xl font-semibold text-foreground">Aggiornamenti</h3>
          </div>
          <div className="space-y-4">
            {[
              { who: "Marco B.", what: "ha caricato il diario alimentare", when: "20 min fa", color: "primary" },
              { who: "Giulia R.", what: "ha richiesto sostituzione pasto", when: "1 ora fa", color: "accent" },
              { who: "Sara M.", what: "ha registrato peso 64.2kg", when: "3 ore fa", color: "primary" },
              { who: "Andrea C.", what: "ha completato la settimana", when: "ieri", color: "accent" },
              { who: "Davide R.", what: "nuovo messaggio", when: "ieri", color: "primary" },
            ].map((act, i) => (
              <div key={i} className="flex gap-3">
                <div className={`h-2 w-2 rounded-full mt-1.5 shrink-0 ${act.color === "accent" ? "bg-accent" : "bg-primary"}`} />
                <div className="flex-1">
                  <p className="text-sm text-foreground">
                    <span className="font-medium">{act.who}</span>{" "}
                    <span className="text-muted-foreground">{act.what}</span>
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">{act.when}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
