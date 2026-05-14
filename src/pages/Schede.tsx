import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dumbbell, Copy, MoreVertical, Users } from "lucide-react";
import { NewSchedaDialog } from "@/components/NewSchedaDialog";

const initialTemplates = [
  { name: "Push / Pull / Legs", level: "Intermedio", days: 6, exercises: 32, assigned: 12, tag: "Hypertrophy" },
  { name: "Upper / Lower 4 days", level: "Tutti", days: 4, exercises: 24, assigned: 8, tag: "Recomp" },
  { name: "Forza 5/3/1 BBB", level: "Avanzato", days: 4, exercises: 16, assigned: 5, tag: "Forza" },
  { name: "Full Body Beginner", level: "Principiante", days: 3, exercises: 18, assigned: 7, tag: "Generale" },
  { name: "Powerbuilding 6 days", level: "Avanzato", days: 6, exercises: 38, assigned: 4, tag: "Forza" },
  { name: "Bro Split classico", level: "Intermedio", days: 5, exercises: 30, assigned: 6, tag: "Hypertrophy" },
];

const todayWorkout = [
  { name: "Panca piana", sets: "4", reps: "6-8", rest: "2'30''", rpe: "8" },
  { name: "Military press manubri", sets: "3", reps: "8-10", rest: "2'", rpe: "8" },
  { name: "Croci ai cavi", sets: "3", reps: "12-15", rest: "90''", rpe: "9" },
  { name: "Push down", sets: "4", reps: "10-12", rest: "60''", rpe: "9" },
  { name: "French press", sets: "3", reps: "10", rest: "60''", rpe: "8" },
];

export default function Schede() {
  const [templates, setTemplates] = useState(initialTemplates);

  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader
        eyebrow="Programmazione"
        title="Schede di allenamento"
        description="Crea, modifica e assegna programmi ai tuoi atleti. Riutilizza i template per risparmiare tempo."
      >
        <Button variant="outline">Libreria esercizi</Button>
        <NewSchedaDialog
          trigger={<Button className="bg-primary hover:bg-primary/90">Nuova scheda</Button>}
          onCreate={(data) =>
            setTemplates((prev) => [
              {
                name: data.name,
                level: "Custom",
                days: 1,
                exercises: data.exercises.length,
                assigned: 0,
                tag: data.description || "Nuova",
              },
              ...prev,
            ])
          }
        />
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Templates */}
        <div className="lg:col-span-2">
          <h2 className="font-display text-2xl font-semibold text-foreground mb-4">Template</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {templates.map((t) => (
              <Card key={t.name} className="p-5 shadow-soft hover:shadow-card transition-base border-border/60 cursor-pointer group">
                <div className="flex items-start justify-between mb-3">
                  <div className="h-10 w-10 rounded-xl bg-primary-soft flex items-center justify-center">
                    <Dumbbell className="h-5 w-5 text-primary" />
                  </div>
                  <Button variant="ghost" size="icon" className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-base">
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                </div>
                <h3 className="font-display text-lg font-semibold text-foreground mb-1">{t.name}</h3>
                <Badge variant="secondary" className="bg-accent-soft text-accent border-0 mb-4">{t.tag}</Badge>
                <div className="flex items-center justify-between text-xs text-muted-foreground border-t border-border pt-3">
                  <span>{t.level}</span>
                  <span className="tabular-nums">{t.days} giorni · {t.exercises} es.</span>
                </div>
                <div className="flex items-center gap-1.5 mt-2 text-xs text-muted-foreground">
                  <Users className="h-3 w-3" />
                  <span>Assegnato a {t.assigned} atleti</span>
                </div>
              </Card>
            ))}
          </div>
        </div>

        {/* Workout preview */}
        <div>
          <h2 className="font-display text-2xl font-semibold text-foreground mb-4">Anteprima</h2>
          <Card className="p-6 shadow-soft border-border/60 bg-gradient-soft">
            <div className="flex items-center justify-between mb-5">
              <div>
                <p className="text-xs uppercase tracking-wider text-accent font-medium mb-1">Push Day A</p>
                <h3 className="font-display text-xl font-semibold text-foreground">Petto + Spalle + Tricipiti</h3>
              </div>
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <Copy className="h-4 w-4" />
              </Button>
            </div>

            <div className="space-y-1 mb-4">
              {todayWorkout.map((ex, i) => (
                <div key={i} className="p-3 bg-card rounded-lg border border-border/60 hover:border-primary/30 transition-base">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <p className="text-sm font-medium text-foreground">{ex.name}</p>
                    <Badge variant="secondary" className="bg-primary-soft text-primary border-0 text-[10px] tabular-nums">
                      RPE {ex.rpe}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <p className="text-muted-foreground">Set</p>
                      <p className="font-medium text-foreground tabular-nums">{ex.sets}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Rep</p>
                      <p className="font-medium text-foreground tabular-nums">{ex.reps}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Recupero</p>
                      <p className="font-medium text-foreground tabular-nums">{ex.rest}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <Button className="w-full bg-primary hover:bg-primary/90">Assegna ad atleta</Button>
          </Card>
        </div>
      </div>
    </div>
  );
}
