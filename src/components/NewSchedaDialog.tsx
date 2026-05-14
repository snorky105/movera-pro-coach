import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Plus, Trash2, Dumbbell } from "lucide-react";
import { toast } from "@/hooks/use-toast";

type Exercise = {
  id: string;
  name: string;
  sets: string;
  reps: string;
  rest: string;
  notes: string;
};

const emptyExercise = (): Exercise => ({
  id: crypto.randomUUID(),
  name: "",
  sets: "",
  reps: "",
  rest: "",
  notes: "",
});

interface Props {
  trigger: React.ReactNode;
  onCreate?: (data: { name: string; description: string; exercises: Exercise[] }) => void;
}

export function NewSchedaDialog({ trigger, onCreate }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [exercises, setExercises] = useState<Exercise[]>([emptyExercise()]);

  const updateEx = (id: string, patch: Partial<Exercise>) =>
    setExercises((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));

  const removeEx = (id: string) =>
    setExercises((prev) => (prev.length === 1 ? prev : prev.filter((e) => e.id !== id)));

  const reset = () => {
    setName("");
    setDescription("");
    setExercises([emptyExercise()]);
  };

  const handleSubmit = () => {
    if (!name.trim()) {
      toast({ title: "Nome richiesto", description: "Inserisci un nome per la scheda.", variant: "destructive" });
      return;
    }
    const valid = exercises.filter((e) => e.name.trim());
    if (valid.length === 0) {
      toast({ title: "Esercizi richiesti", description: "Aggiungi almeno un esercizio.", variant: "destructive" });
      return;
    }
    onCreate?.({ name: name.trim(), description: description.trim(), exercises: valid });
    toast({ title: "Scheda creata", description: `"${name}" salvata con ${valid.length} esercizi.` });
    reset();
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Nuova scheda di allenamento</DialogTitle>
          <DialogDescription>
            Definisci nome, descrizione e aggiungi gli esercizi con set, ripetizioni, recupero e note.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="scheda-name">Nome scheda *</Label>
              <Input
                id="scheda-name"
                placeholder="Es. Push Day A"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="scheda-desc">Descrizione</Label>
              <Input
                id="scheda-desc"
                placeholder="Es. Petto + Spalle + Tricipiti"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={120}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-lg font-semibold text-foreground flex items-center gap-2">
                <Dumbbell className="h-4 w-4 text-primary" />
                Esercizi ({exercises.length})
              </h3>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setExercises((p) => [...p, emptyExercise()])}
              >
                <Plus className="h-4 w-4" />
                Aggiungi esercizio
              </Button>
            </div>

            <div className="space-y-3">
              {exercises.map((ex, idx) => (
                <Card key={ex.id} className="p-4 border-border/60">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <span className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                      Esercizio {idx + 1}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={() => removeEx(ex.id)}
                      disabled={exercises.length === 1}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Nome esercizio *</Label>
                      <Input
                        placeholder="Es. Panca piana bilanciere"
                        value={ex.name}
                        onChange={(e) => updateEx(ex.id, { name: e.target.value })}
                        maxLength={80}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Set</Label>
                        <Input
                          placeholder="4"
                          value={ex.sets}
                          onChange={(e) => updateEx(ex.id, { sets: e.target.value })}
                          maxLength={10}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Ripetizioni</Label>
                        <Input
                          placeholder="6-8"
                          value={ex.reps}
                          onChange={(e) => updateEx(ex.id, { reps: e.target.value })}
                          maxLength={15}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Recupero</Label>
                        <Input
                          placeholder="2'30''"
                          value={ex.rest}
                          onChange={(e) => updateEx(ex.id, { rest: e.target.value })}
                          maxLength={15}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">Note</Label>
                      <Textarea
                        placeholder="Tecnica, RPE, varianti…"
                        value={ex.notes}
                        onChange={(e) => updateEx(ex.id, { notes: e.target.value })}
                        rows={2}
                        maxLength={300}
                      />
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Annulla</Button>
          <Button onClick={handleSubmit} className="bg-primary hover:bg-primary/90">
            Salva scheda
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
