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
import { Plus, Trash2, BookOpen, Pencil, Check, X } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import {
  addCustomExercise,
  defaultExerciseLibrary,
  deleteCustomExercise,
  fetchCustomExercises,
  LIBRARY_GROUPS,
  MUSCLE_GROUPS,
  updateCustomExercise,
  type LibraryExercise,
  type MuscleGroup,
} from "@/lib/exercises";

interface Props {
  trigger: React.ReactNode;
}

export function ExerciseLibraryDialog({ trigger }: Props) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState<LibraryExercise[]>([]);
  const [query, setQuery] = useState("");
  const [newName, setNewName] = useState("");
  const [newGroup, setNewGroup] = useState<MuscleGroup>("Petto");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editGroup, setEditGroup] = useState<MuscleGroup>("Petto");

  useEffect(() => {
    if (!open) return;
    if (!userId) {
      setCustom([]);
      return;
    }
    fetchCustomExercises()
      .then(setCustom)
      .catch((e) => toast({ title: "Errore caricamento libreria", description: (e as Error).message, variant: "destructive" }));
  }, [open, userId]);

  const handleAdd = async () => {
    const name = newName.trim();
    if (!name) {
      toast({ title: "Nome richiesto", variant: "destructive" });
      return;
    }
    if (!userId) {
      toast({ title: "Devi essere autenticato", variant: "destructive" });
      return;
    }
    try {
      const created = await addCustomExercise(userId, name, newGroup);
      setCustom((prev) => [...prev, created]);
      setNewName("");
      toast({ title: "Esercizio aggiunto", description: `${name} · ${newGroup}` });
    } catch (e) {
      toast({ title: "Errore", description: (e as Error).message, variant: "destructive" });
    }
  };

  const handleRemove = async (id: string) => {
    try {
      await deleteCustomExercise(id);
      setCustom((prev) => prev.filter((e) => e.id !== id));
      if (editingId === id) setEditingId(null);
    } catch (e) {
      toast({ title: "Errore eliminazione", description: (e as Error).message, variant: "destructive" });
    }
  };

  const startEdit = (ex: LibraryExercise) => {
    setEditingId(ex.id);
    setEditName(ex.name);
    setEditGroup(ex.group === "Gambe" || ex.group === "Sport" ? "Quadricipiti" : ex.group);
  };

  const cancelEdit = () => setEditingId(null);

  const saveEdit = async (id: string) => {
    const name = editName.trim();
    if (!name) {
      toast({ title: "Nome richiesto", variant: "destructive" });
      return;
    }
    try {
      await updateCustomExercise(id, name, editGroup);
      setCustom((prev) => prev.map((e) => (e.id === id ? { ...e, name, group: editGroup } : e)));
      setEditingId(null);
      toast({ title: "Esercizio aggiornato" });
    } catch (e) {
      toast({ title: "Errore aggiornamento", description: (e as Error).message, variant: "destructive" });
    }
  };

  const grouped = useMemo(() => {
    const all = [...defaultExerciseLibrary, ...custom];
    const q = query.trim().toLowerCase();
    const filtered = q ? all.filter((e) => e.name.toLowerCase().includes(q)) : all;
    return LIBRARY_GROUPS.map((g) => ({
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
            La tua libreria personale: sfoglia gli esercizi predefiniti per gruppo muscolare o aggiungi, modifica ed elimina i tuoi personalizzati.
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
                    <h4 className="font-display text-base font-bold text-foreground">{group}</h4>
                    <Badge variant="secondary" className="bg-primary-soft text-primary border-0">
                      {items.length}
                    </Badge>
                  </div>
                  <div className="space-y-1.5">
                    {items.map((ex) => {
                      const isEditing = editingId === ex.id;
                      return (
                        <div
                          key={ex.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-card border border-border/60"
                        >
                          {isEditing ? (
                            <>
                              <div className="flex-1 grid grid-cols-1 md:grid-cols-[1fr,160px] gap-2">
                                <Input
                                  value={editName}
                                  onChange={(e) => setEditName(e.target.value)}
                                  maxLength={80}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") saveEdit(ex.id);
                                    if (e.key === "Escape") cancelEdit();
                                  }}
                                  autoFocus
                                />
                                <Select value={editGroup} onValueChange={(v) => setEditGroup(v as MuscleGroup)}>
                                  <SelectTrigger className="h-9">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {MUSCLE_GROUPS.map((g) => (
                                      <SelectItem key={g} value={g}>{g}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-primary"
                                  onClick={() => saveEdit(ex.id)}
                                  aria-label="Salva"
                                >
                                  <Check className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground"
                                  onClick={cancelEdit}
                                  aria-label="Annulla"
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-sm text-foreground truncate">{ex.name}</span>
                                {ex.custom && (
                                  <Badge variant="outline" className="text-[10px] h-5">Custom</Badge>
                                )}
                              </div>
                              {ex.custom && (
                                <div className="flex items-center gap-1 shrink-0">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-muted-foreground hover:text-primary"
                                    onClick={() => startEdit(ex)}
                                    aria-label="Modifica esercizio"
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                    onClick={() => handleRemove(ex.id)}
                                    aria-label="Elimina esercizio"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}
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
