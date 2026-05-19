import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, BookOpen } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import {
  defaultExerciseLibrary,
  getCustomExercises,
  MUSCLE_GROUPS,
  saveCustomExercises,
  type LibraryExercise,
  type MuscleGroup,
} from "@/lib/exercises";

interface Props {
  trigger: React.ReactNode;
}

export function ExerciseLibraryDialog({ trigger }: Props) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState<LibraryExercise[]>([]);
  const [query, setQuery] = useState("");
  const [newName, setNewName] = useState("");
  const [newGroup, setNewGroup] = useState<MuscleGroup>("Petto");

  useEffect(() => {
    if (open) setCustom(getCustomExercises());
  }, [open]);

  const persist = (list: LibraryExercise[]) => {
    setCustom(list);
    saveCustomExercises(list);
  };

  const handleAdd = () => {
    const name = newName.trim();
    if (!name) {
      toast({ title: "Nome richiesto", variant: "destructive" });
      return;
    }
    const next = [
      ...custom,
      { id: crypto.randomUUID(), name, group: newGroup, custom: true },
    ];
    persist(next);
    setNewName("");
    toast({ title: "Esercizio aggiunto", description: `${name} · ${newGroup}` });
  };

  const handleRemove = (id: string) => {
    persist(custom.filter((e) => e.id !== id));
  };

  const grouped = useMemo(() => {
    const all = [...defaultExerciseLibrary, ...custom];
    const q = query.trim().toLowerCase();
    const filtered = q ? all.filter((e) => e.name.toLowerCase().includes(q)) : all;
    return MUSCLE_GROUPS.map((g) => ({
      group: g,
      items: filtered.filter((e) => e.group === g),
    })).filter((s) => s.items.length > 0);
  }, [custom, query]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary" />
            Libreria esercizi
          </DialogTitle>
          <DialogDescription>
            Sfoglia gli esercizi predefiniti per gruppo muscolare o aggiungi i tuoi personalizzati.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-2">
          {/* Add custom */}
          <Card className="p-4 border-border/60 bg-muted/30">
            <Label className="text-sm font-semibold mb-3 block">Aggiungi esercizio personalizzato</Label>
            <div className="grid grid-cols-1 md:grid-cols-[1fr,180px,auto] gap-2">
              <Input
                placeholder="Es. Pull over manubrio"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={80}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAdd();
                }}
              />
              <Select value={newGroup} onValueChange={(v) => setNewGroup(v as MuscleGroup)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MUSCLE_GROUPS.map((g) => (
                    <SelectItem key={g} value={g}>{g}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button onClick={handleAdd} className="bg-primary hover:bg-primary/90">
                <Plus className="h-4 w-4" />
                Aggiungi
              </Button>
            </div>
          </Card>

          {/* Search */}
          <Input
            placeholder="Cerca esercizio…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          {/* Grouped list */}
          <ScrollArea className="h-[400px] pr-3">
            <div className="space-y-5">
              {grouped.map(({ group, items }) => (
                <div key={group}>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-display text-base font-semibold text-foreground">{group}</h4>
                    <Badge variant="secondary" className="bg-primary-soft text-primary border-0">
                      {items.length}
                    </Badge>
                  </div>
                  <div className="space-y-1.5">
                    {items.map((ex) => (
                      <div
                        key={ex.id}
                        className="flex items-center justify-between px-3 py-2 rounded-md bg-card border border-border/60"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-foreground">{ex.name}</span>
                          {ex.custom && (
                            <Badge variant="outline" className="text-[10px] h-5">Custom</Badge>
                          )}
                        </div>
                        {ex.custom && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            onClick={() => handleRemove(ex.id)}
                            aria-label="Elimina esercizio"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {grouped.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Nessun esercizio trovato.
                </p>
              )}
            </div>
          </ScrollArea>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Chiudi</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
