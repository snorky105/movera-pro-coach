import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Users, Dumbbell, Apple, TrendingUp, Clock, ArrowRight, Video, MessageSquare } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";
import { useAuth } from "@/hooks/useAuth";

const weightData = [
  { w: "S1", peso: 82.4, target: 80 },
  { w: "S2", peso: 81.8, target: 80 },
  { w: "S3", peso: 81.1, target: 80 },
  { w: "S4", peso: 80.6, target: 80 },
  { w: "S5", peso: 80.2, target: 80 },
  { w: "S6", peso: 79.7, target: 80 },
  { w: "S7", peso: 79.3, target: 80 },
  { w: "S8", peso: 78.9, target: 80 },
];

const sessions = [
  { time: "08:30", name: "Marco Bianchi", type: "Forza — Upper", duration: "60 min", mode: "in studio" },
  { time: "10:00", name: "Giulia Rossi", type: "Check-in nutrizionale", duration: "30 min", mode: "video" },
  { time: "14:30", name: "Andrea Conti", type: "Hypertrophy — Pull", duration: "75 min", mode: "in studio" },
  { time: "17:00", name: "Sara Moretti", type: "Valutazione iniziale", duration: "45 min", mode: "in studio" },
  { time: "18:30", name: "Davide Russo", type: "Conditioning", duration: "60 min", mode: "video" },
];

const athletes = [
  { name: "Marco Bianchi", goal: "Cut — 8kg", progress: 72, plan: "Push/Pull/Legs", initials: "MB" },
  { name: "Giulia Rossi", goal: "Recomp", progress: 54, plan: "Upper/Lower", initials: "GR" },
  { name: "Andrea Conti", goal: "Massa +5kg", progress: 38, plan: "Bro split", initials: "AC" },
  { name: "Sara Moretti", goal: "Performance", progress: 88, plan: "Powerbuilding", initials: "SM" },
];

export default function Dashboard() {
  const { fullName, user } = useAuth();
  const greetingName = fullName || (user?.user_metadata?.full_name as string | undefined) || user?.email?.split("@")[0] || "Coach";

  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader
        eyebrow={`Buongiorno, ${greetingName}`}
        title="Dashboard"
        description="Panoramica della tua attività di coaching: atleti attivi, sessioni di oggi e progressi in corso."
      >
        <Button variant="outline" className="border-border">Esporta report</Button>
        <Button className="bg-primary hover:bg-primary/90">Nuova sessione</Button>
      </PageHeader>

      {/* KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard label="Atleti attivi" value="42" delta={{ value: "+3", positive: true }} icon={Users} accent="primary" />
        <StatCard label="Sessioni oggi" value="5" delta={{ value: "+1", positive: true }} icon={Clock} accent="accent" />
        <StatCard label="Schede attive" value="38" delta={{ value: "+2", positive: true }} icon={Dumbbell} accent="primary" />
        <StatCard label="Aderenza media" value="87%" delta={{ value: "+4%", positive: true }} icon={TrendingUp} accent="success" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Chart */}
        <Card className="lg:col-span-2 p-6 shadow-soft border-border/60">
          <div className="flex items-start justify-between mb-6">
            <div>
              <h3 className="font-display text-xl font-semibold text-foreground">Trend peso atleti</h3>
              <p className="text-sm text-muted-foreground mt-0.5">Media ponderata sui clienti in fase di cut</p>
            </div>
            <Badge variant="secondary" className="bg-primary-soft text-primary border-0">8 settimane</Badge>
          </div>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weightData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="pesoGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="w" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} domain={['dataMin - 1', 'dataMax + 1']} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--popover))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "12px",
                    boxShadow: "var(--shadow-md)",
                    fontSize: "12px",
                  }}
                />
                <Area type="monotone" dataKey="peso" stroke="hsl(var(--primary))" strokeWidth={2.5} fill="url(#pesoGrad)" />
                <Area type="monotone" dataKey="target" stroke="hsl(var(--accent))" strokeWidth={1.5} strokeDasharray="4 4" fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Sessions today */}
        <Card className="p-6 shadow-soft border-border/60">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display text-xl font-semibold text-foreground">Oggi</h3>
              <p className="text-sm text-muted-foreground mt-0.5">5 sessioni in agenda</p>
            </div>
          </div>
          <div className="space-y-1">
            {sessions.map((s, i) => (
              <div key={i} className="flex items-start gap-3 p-2.5 -mx-2 rounded-lg hover:bg-muted/60 transition-base cursor-pointer">
                <div className="w-12 shrink-0 text-right">
                  <p className="text-sm font-semibold text-foreground tabular-nums">{s.time}</p>
                </div>
                <div className="w-px self-stretch bg-border mt-1" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{s.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{s.type}</p>
                </div>
                {s.mode === "video" ? (
                  <Video className="h-3.5 w-3.5 text-accent mt-1 shrink-0" />
                ) : null}
              </div>
            ))}
          </div>
          <Button variant="ghost" className="w-full mt-4 text-primary hover:text-primary hover:bg-primary-soft">
            Vedi calendario completo
            <ArrowRight className="h-4 w-4 ml-1" />
          </Button>
        </Card>
      </div>

      {/* Athletes + activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 p-6 shadow-soft border-border/60">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display text-xl font-semibold text-foreground">Atleti in evidenza</h3>
              <p className="text-sm text-muted-foreground mt-0.5">Progressi verso gli obiettivi assegnati</p>
            </div>
            <Button variant="ghost" size="sm" className="text-primary">Vedi tutti</Button>
          </div>
          <div className="space-y-4">
            {athletes.map((a) => (
              <div key={a.name} className="flex items-center gap-4 p-3 -mx-3 rounded-xl hover:bg-muted/50 transition-base cursor-pointer">
                <Avatar className="h-11 w-11">
                  <AvatarFallback className="bg-primary-soft text-primary font-medium text-sm">
                    {a.initials}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-3 mb-1.5">
                    <p className="text-sm font-medium text-foreground truncate">{a.name}</p>
                    <span className="text-xs text-muted-foreground tabular-nums">{a.progress}%</span>
                  </div>
                  <Progress value={a.progress} className="h-1.5" />
                  <div className="flex items-center gap-3 mt-1.5">
                    <span className="text-xs text-muted-foreground">{a.goal}</span>
                    <span className="text-xs text-muted-foreground">•</span>
                    <span className="text-xs text-muted-foreground">{a.plan}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6 shadow-soft border-border/60 bg-gradient-soft">
          <div className="flex items-center gap-2 mb-4">
            <MessageSquare className="h-4 w-4 text-accent" />
            <h3 className="font-display text-xl font-semibold text-foreground">Attività recente</h3>
          </div>
          <div className="space-y-4">
            {[
              { who: "Marco B.", what: "ha completato 'Push Day A'", when: "12 min fa", color: "primary" },
              { who: "Giulia R.", what: "ha caricato foto progresso", when: "1 ora fa", color: "accent" },
              { who: "Sara M.", what: "ha registrato peso 64.2kg", when: "2 ore fa", color: "primary" },
              { who: "Andrea C.", what: "ha richiesto modifica scheda", when: "ieri", color: "accent" },
              { who: "Davide R.", what: "ha completato check-in", when: "ieri", color: "primary" },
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
