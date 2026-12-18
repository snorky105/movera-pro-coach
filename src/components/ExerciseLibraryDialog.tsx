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
import { Trash2, BookOpen, Pencil } from "lucide-react";
import { CustomExerciseForm } from "@/components/CustomExerciseForm";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import {
  defaultExerciseLibrary,
  deleteCustomExercise,
  fetchCustomExercises,
  LIBRARY_GROUPS,
  type LibraryExercise,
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
  const [editingId, setEditingId] = useState<string | null>(null);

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

  const handleRemove = async (id: string) => {
    try {
      await deleteCustomExercise(id);
      setCustom((prev) => prev.filter((e) => e.id !== id));
      if (editingId === id) setEditingId(null);
    } catch (e) {
      toast({ title: "Errore eliminazione", description: (e as Error).message, variant: "destructive" });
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
            <CustomExerciseForm submitLabel="Aggiungi" onSaved={(created) => setCustom((prev) => [...prev, created])} />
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
                            <CustomExerciseForm
                              exercise={ex}
                              submitLabel="Salva"
                              onCancel={() => setEditingId(null)}
                              onSaved={(saved) => {
                                setCustom((prev) => prev.map((e) => (e.id === saved.id ? saved : e)));
                                setEditingId(null);
                              }}
                            />
                          ) : (
                            <>
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-sm text-foreground truncate">{ex.name}</span>
                                {ex.custom && (
                                  <Badge variant="outline" className="text-[10px] h-5">Custom</Badge>
                                )}
                                {(ex.video_url || ex.video_path) && (
                                  <Badge variant="outline" className="text-[10px] h-5">Video</Badge>
                                )}
                              </div>
                              {ex.custom && (
                                <div className="flex items-center gap-1 shrink-0">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-muted-foreground hover:text-primary"
                                    onClick={() => setEditingId(ex.id)}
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
