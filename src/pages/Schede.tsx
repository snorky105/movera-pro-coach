import { useState, useMemo } from "react";
import { format } from "date-fns";
import { it } from "date-fns/locale";
import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dumbbell, Copy, Users, Pencil, CalendarIcon, Trash2 } from "lucide-react";
import { NewSchedaDialog, type SchedaData } from "@/components/NewSchedaDialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { mockAthletes } from "@/lib/athletes";
import { toast } from "@/hooks/use-toast";
import { ExerciseLibraryDialog } from "@/components/ExerciseLibraryDialog";

type SchedaRow = SchedaData & {
  id: string;
  level: string;
  tag: string;
};

const initialTemplates: SchedaRow[] = [
  {
    id: "tpl-1",
    name: "Push / Pull / Legs",
    description: "Hypertrophy 6 giorni",
    level: "Intermedio",
    tag: "Hypertrophy",
    athleteIds: ["marco", "giulia", "andrea"],
    exercises: [
      { id: "e1", name: "Panca piana", sets: "4", reps: "6-8", rest: "2'30''", notes: "RPE 8" },
      { id: "e2", name: "Military press manubri", sets: "3", reps: "8-10", rest: "2'", notes: "" },
      { id: "e3", name: "Croci ai cavi", sets: "3", reps: "12-15", rest: "90''", notes: "" },
    ],
  },
  {
    id: "tpl-2",
    name: "Upper / Lower 4 days",
    description: "Recomp",
    level: "Tutti",
    tag: "Recomp",
    athleteIds: ["sara", "elena"],
    exercises: [
      { id: "e1", name: "Squat", sets: "4", reps: "6", rest: "3'", notes: "" },
      { id: "e2", name: "Stacco rumeno", sets: "3", reps: "8", rest: "2'", notes: "" },
    ],
  },
  {
    id: "tpl-3",
    name: "Forza 5/3/1 BBB",
    description: "Forza pura",
    level: "Avanzato",
    tag: "Forza",
    athleteIds: ["chiara"],
    exercises: [
      { id: "e1", name: "Panca 5/3/1", sets: "3", reps: "5/3/1", rest: "3'", notes: "" },
    ],
  },
];

const todayWorkout = [
  { name: "Panca piana", sets: "4", reps: "6-8", rest: "2'30''", rpe: "8" },
  { name: "Military press manubri", sets: "3", reps: "8-10", rest: "2'", rpe: "8" },
  { name: "Croci ai cavi", sets: "3", reps: "12-15", rest: "90''", rpe: "9" },
  { name: "Push down", sets: "4", reps: "10-12", rest: "60''", rpe: "9" },
  { name: "French press", sets: "3", reps: "10", rest: "60''", rpe: "8" },
];

export default function Schede() {
  const [templates, setTemplates] = useState<SchedaRow[]>(initialTemplates);
  const [athleteFilter, setAthleteFilter] = useState<string>("all");

  const filteredTemplates = useMemo(() => {
    if (athleteFilter === "all") return templates;
    return templates.filter((t) => t.athleteIds.includes(athleteFilter));
  }, [templates, athleteFilter]);

  const handleCreate = (data: SchedaData) => {
    setTemplates((prev) => [
      {
        ...data,
        id: crypto.randomUUID(),
        level: "Custom",
        tag: data.description || "Nuova",
      },
      ...prev,
    ]);
  };

  const handleEdit = (id: string, data: SchedaData) => {
    setTemplates((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, ...data, tag: data.description || t.tag } : t
      )
    );
  };

  const handleDelete = (id: string) => {
    const removed = templates.find((t) => t.id === id);
    setTemplates((prev) => prev.filter((t) => t.id !== id));
    toast({
      title: "Scheda eliminata",
      description: removed ? `"${removed.name}" è stata rimossa dalla libreria.` : undefined,
    });
  };

  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader
        eyebrow="Programmazione"
        title="Schede di allenamento"
        description="Crea, modifica e assegna programmi ai tuoi atleti. Riutilizza i template per risparmiare tempo."
      >
        <ExerciseLibraryDialog
          trigger={<Button variant="outline">Libreria esercizi</Button>}
        />
        <NewSchedaDialog
          trigger={<Button className="bg-primary hover:bg-primary/90">Nuova scheda</Button>}
          onSubmit={handleCreate}
        />
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Templates */}
        <div className="lg:col-span-2">
          <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
            <h2 className="font-display text-2xl font-semibold text-foreground">Template</h2>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Filtra per atleta:</span>
              <Select value={athleteFilter} onValueChange={setAthleteFilter}>
                <SelectTrigger className="w-[200px] h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tutti gli atleti</SelectItem>
                  {mockAthletes.map((a) => (
                    <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {filteredTemplates.length === 0 && (
              <Card className="p-8 col-span-full text-center text-sm text-muted-foreground border-dashed">
                Nessuna scheda assegnata a questo atleta.
              </Card>
            )}
            {filteredTemplates.map((t) => (
              <Card key={t.id} className="p-5 shadow-soft hover:shadow-card transition-base border-border/60 group">
                <div className="flex items-start justify-between mb-3">
                  <div className="h-10 w-10 rounded-xl bg-primary-soft flex items-center justify-center">
                    <Dumbbell className="h-5 w-5 text-primary" />
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-base">
                    <NewSchedaDialog
                      mode="edit"
                      initialData={t}
                      onSubmit={(data) => handleEdit(t.id, data)}
                      trigger={
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label="Modifica scheda"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      }
                    />
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                          aria-label="Elimina scheda"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Eliminare "{t.name}"?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Questa azione è irreversibile. La scheda verrà rimossa definitivamente
                            dalla libreria e non sarà più disponibile per gli atleti assegnati.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Annulla</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => handleDelete(t.id)}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          >
                            Elimina
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
                <h3 className="font-display text-lg font-semibold text-foreground mb-1">{t.name}</h3>
                <Badge variant="secondary" className="bg-accent-soft text-accent border-0 mb-4">{t.tag}</Badge>
                <div className="flex items-center justify-between text-xs text-muted-foreground border-t border-border pt-3">
                  <span>{t.level}</span>
                  <span className="tabular-nums">{t.exercises.length} es.</span>
                </div>
                <div className="flex items-center gap-1.5 mt-2 text-xs text-muted-foreground">
                  <Users className="h-3 w-3" />
                  <span>Assegnato a {t.athleteIds.length} atleti</span>
                </div>
                {t.startDate && (
                  <div className="flex items-center gap-1.5 mt-1 text-xs text-muted-foreground">
                    <CalendarIcon className="h-3 w-3" />
                    <span>Inizio {format(new Date(t.startDate), "d MMM yyyy", { locale: it })}</span>
                  </div>
                )}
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
