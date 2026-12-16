import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Apple, Flame, Beef, Wheat, Droplet } from "lucide-react";
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";
import { useAuth } from "@/hooks/useAuth";


const macros = [
  { name: "Proteine", value: 180, color: "hsl(var(--primary))", icon: Beef, unit: "g", kcal: 720 },
  { name: "Carboidrati", value: 280, color: "hsl(var(--accent))", icon: Wheat, unit: "g", kcal: 1120 },
  { name: "Grassi", value: 70, color: "hsl(var(--chart-4))", icon: Droplet, unit: "g", kcal: 630 },
];

const meals = [
  { name: "Colazione", time: "07:30", kcal: 520, items: ["Avena 80g", "Whey 30g", "Mirtilli 100g", "Mandorle 15g"] },
  { name: "Spuntino", time: "10:30", kcal: 280, items: ["Yogurt greco 200g", "Miele 15g", "Noci 20g"] },
  { name: "Pranzo", time: "13:00", kcal: 780, items: ["Riso basmati 120g", "Petto di pollo 200g", "Verdure miste", "Olio EVO 10g"] },
  { name: "Pre-workout", time: "16:30", kcal: 220, items: ["Banana 1", "Caffè", "Whey 25g"] },
  { name: "Cena", time: "20:30", kcal: 670, items: ["Salmone 180g", "Patate dolci 200g", "Asparagi", "Olio EVO 10g"] },
];

const totalKcal = macros.reduce((s, m) => s + m.kcal, 0);
const pieData = macros.map((m) => ({ name: m.name, value: m.kcal, color: m.color }));

export default function Nutrizione() {
  const { activeRole } = useAuth();
  const canEdit = activeRole === "nutrizionista";
  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader
        eyebrow="Piani alimentari"
        title="Nutrizione"
        description="Costruisci piani su misura: macro, pasti, ricette. Assegna ai tuoi atleti e monitora l'aderenza."
      >
        {canEdit && <Button variant="outline">Database alimenti</Button>}
        {canEdit && <Button className="bg-primary hover:bg-primary/90">Nuovo piano</Button>}
      </PageHeader>


      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Total */}
        <Card className="p-6 shadow-soft border-border/60 bg-gradient-soft">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="h-10 w-10 rounded-xl bg-accent-soft flex items-center justify-center">
                <Flame className="h-5 w-5 text-accent" />
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Target giornaliero</p>
                <p className="font-display text-3xl font-semibold tracking-tight text-foreground">{totalKcal} <span className="text-sm text-muted-foreground font-sans">kcal</span></p>
              </div>
            </div>
          </div>
          <div className="h-[180px] relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={75} paddingAngle={3} dataKey="value">
                  {pieData.map((e, i) => <Cell key={i} fill={e.color} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <p className="text-xs text-muted-foreground">Pasti</p>
              <p className="font-display text-2xl font-semibold text-foreground">5</p>
            </div>
          </div>
        </Card>

        {/* Macro breakdown */}
        <Card className="lg:col-span-2 p-6 shadow-soft border-border/60">
          <h3 className="font-display text-xl font-semibold text-foreground mb-5">Ripartizione macro</h3>
          <div className="space-y-4">
            {macros.map((m) => {
              const pct = Math.round((m.kcal / totalKcal) * 100);
              return (
                <div key={m.name}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: m.color + "1A" }}>
                        <m.icon className="h-4 w-4" style={{ color: m.color }} />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">{m.name}</p>
                        <p className="text-xs text-muted-foreground">{m.value}{m.unit} • {m.kcal} kcal</p>
                      </div>
                    </div>
                    <span className="text-sm font-medium text-foreground tabular-nums">{pct}%</span>
                  </div>
                  <div className="h-2 bg-muted rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-base" style={{ width: `${pct}%`, backgroundColor: m.color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Meals */}
      <Card className="p-6 shadow-soft border-border/60">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <Apple className="h-5 w-5 text-primary" />
            <h3 className="font-display text-xl font-semibold text-foreground">Piano del giorno — Marco Bianchi</h3>
          </div>
          <Badge variant="secondary" className="bg-primary-soft text-primary border-0">Cut · 2470 kcal</Badge>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {meals.map((m) => (
            <div key={m.name} className="p-4 rounded-xl border border-border/60 hover:border-primary/30 hover:shadow-soft transition-base bg-card">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs uppercase tracking-wider text-muted-foreground font-medium">{m.time}</p>
                <span className="text-xs font-semibold text-accent tabular-nums">{m.kcal}</span>
              </div>
              <p className="font-display text-base font-semibold text-foreground mb-3">{m.name}</p>
              <ul className="space-y-1">
                {m.items.map((it, i) => (
                  <li key={i} className="text-xs text-muted-foreground flex items-start gap-1.5">
                    <span className="h-1 w-1 rounded-full bg-primary mt-1.5 shrink-0" />
                    <span>{it}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
