import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dumbbell, TrendingDown, Flame, CalendarDays, ArrowRight, CheckCircle2, Target } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";

const myWeight = [
  { w: "S1", peso: 78.4 },
  { w: "S2", peso: 78.0 },
  { w: "S3", peso: 77.6 },
  { w: "S4", peso: 77.2 },
  { w: "S5", peso: 76.9 },
  { w: "S6", peso: 76.5 },
  { w: "S7", peso: 76.1 },
  { w: "S8", peso: 75.8 },
];

const upcoming = [
  { day: "Oggi", time: "18:00", title: "Upper — Push", duration: "60 min" },
  { day: "Domani", time: "07:30", title: "Cardio Z2", duration: "40 min" },
  { day: "Gio", time: "18:00", title: "Lower — Squat focus", duration: "75 min" },
  { day: "Sab", time: "10:00", title: "Full body conditioning", duration: "50 min" },
];

const todayWorkout = [
  { name: "Panca piana", sets: "4 x 6", done: true },
  { name: "Military press", sets: "3 x 8", done: true },
  { name: "Croci ai cavi", sets: "3 x 12", done: false },
  { name: "Alzate laterali", sets: "4 x 12", done: false },
  { name: "Push down", sets: "3 x 10", done: false },
];

export function AthleteDashboard({ greetingName }: { greetingName: string }) {
  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader
        eyebrow={`Buongiorno, ${greetingName}`}
        title="Il tuo allenamento"
        description="Segui i tuoi progressi, completa le sessioni e tieni traccia degli obiettivi assegnati dal tuo coach."
      >
        <Button variant="outline" className="border-border">Registra peso</Button>
        <Button className="bg-primary hover:bg-primary/90">Inizia sessione</Button>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard label="Peso attuale" value="75.8 kg" delta={{ value: "-2.6", positive: true }} icon={TrendingDown} accent="success" />
        <StatCard label="Sessioni settimana" value="3 / 4" delta={{ value: "+1", positive: true }} icon={Dumbbell} accent="primary" />
        <StatCard label="Aderenza" value="92%" delta={{ value: "+5%", positive: true }} icon={Flame} accent="accent" />
        <StatCard label="Prossima sessione" value="Oggi 18:00" icon={CalendarDays} accent="primary" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        <Card className="lg:col-span-2 p-6 shadow-soft border-border/60">
          <div className="flex items-start justify-between mb-6">
            <div>
              <h3 className="font-display text-xl font-semibold text-foreground">Il tuo peso</h3>
              <p className="text-sm text-muted-foreground mt-0.5">Andamento ultime 8 settimane — obiettivo 74 kg</p>
            </div>
            <Badge variant="secondary" className="bg-primary-soft text-primary border-0">−2.6 kg</Badge>
          </div>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={myWeight} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="myPesoGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="w" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} domain={['dataMin - 1', 'dataMax + 1']} />
                <Tooltip contentStyle={{ backgroundColor: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: "12px", fontSize: "12px" }} />
                <Area type="monotone" dataKey="peso" stroke="hsl(var(--primary))" strokeWidth={2.5} fill="url(#myPesoGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-6 shadow-soft border-border/60">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display text-xl font-semibold text-foreground">Prossime sessioni</h3>
              <p className="text-sm text-muted-foreground mt-0.5">Settimana corrente</p>
            </div>
          </div>
          <div className="space-y-1">
            {upcoming.map((s, i) => (
              <div key={i} className="flex items-start gap-3 p-2.5 -mx-2 rounded-lg hover:bg-muted/60 transition-base cursor-pointer">
                <div className="w-14 shrink-0">
                  <p className="text-xs font-semibold text-primary">{s.day}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">{s.time}</p>
                </div>
                <div className="w-px self-stretch bg-border mt-1" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{s.title}</p>
                  <p className="text-xs text-muted-foreground">{s.duration}</p>
                </div>
              </div>
            ))}
          </div>
          <Button variant="ghost" className="w-full mt-4 text-primary hover:text-primary hover:bg-primary-soft">
            Calendario completo
            <ArrowRight className="h-4 w-4 ml-1" />
          </Button>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 p-6 shadow-soft border-border/60">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display text-xl font-semibold text-foreground">Allenamento di oggi</h3>
              <p className="text-sm text-muted-foreground mt-0.5">Upper — Push · 5 esercizi</p>
            </div>
            <Badge variant="secondary" className="bg-primary-soft text-primary border-0">2 / 5</Badge>
          </div>
          <div className="space-y-2">
            {todayWorkout.map((ex, i) => (
              <div key={i} className="flex items-center gap-4 p-3 rounded-xl border border-border/60 hover:bg-muted/40 transition-base">
                <CheckCircle2 className={`h-5 w-5 shrink-0 ${ex.done ? "text-primary" : "text-muted-foreground/40"}`} />
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium ${ex.done ? "text-muted-foreground line-through" : "text-foreground"}`}>{ex.name}</p>
                </div>
                <span className="text-xs text-muted-foreground tabular-nums">{ex.sets}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6 shadow-soft border-border/60 bg-gradient-soft">
          <div className="flex items-center gap-2 mb-4">
            <Target className="h-4 w-4 text-accent" />
            <h3 className="font-display text-xl font-semibold text-foreground">I tuoi obiettivi</h3>
          </div>
          <div className="space-y-5">
            {[
              { label: "Cut a 74 kg", value: 65 },
              { label: "Panca 100 kg x 5", value: 80 },
              { label: "Aderenza mensile", value: 92 },
              { label: "Idratazione 2.5L/die", value: 70 },
            ].map((g, i) => (
              <div key={i}>
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-sm font-medium text-foreground">{g.label}</p>
                  <span className="text-xs text-muted-foreground tabular-nums">{g.value}%</span>
                </div>
                <Progress value={g.value} className="h-1.5" />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
