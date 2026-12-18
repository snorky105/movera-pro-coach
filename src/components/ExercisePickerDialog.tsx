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
import { Plus, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card } from "@/components/ui/card";
import { CustomExerciseForm } from "@/components/CustomExerciseForm";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useFavorites } from "@/hooks/useExerciseSearch";
import { useSports } from "@/hooks/useSports";
import { sportDrills } from "@/lib/sports";
import {
  defaultExerciseLibrary,
  fetchCustomExercises,
  LIBRARY_GROUPS,
  type LibraryExercise,
} from "@/lib/exercises";

interface Props {
  trigger: React.ReactNode;
  onPick: (exercises: LibraryExercise[]) => void;
  /** Sport della scheda: i suoi esercizi specifici vengono per primi. */
  sport?: string | null;
}

export function ExercisePickerDialog({ trigger, onPick, sport = null }: Props) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { nameOf } = useSports();
  const favorites = useFavorites();
  const [open, setOpen] = useState(false);
  const [library, setLibrary] = useState<LibraryExercise[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (open) {
      setSelected(new Set());
      setQuery("");
      setCreating(false);
      const base = [...sportDrills(sport), ...defaultExerciseLibrary];
      setLibrary(base);
      if (userId) {
        fetchCustomExercises()
          .then((custom) => setLibrary([...base, ...custom]))
          .catch(() => {});
      }
    }
  }, [open, userId, sport]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q ? library.filter((e) => e.name.toLowerCase().includes(q)) : library;
    return (["Sport", ...LIBRARY_GROUPS] as const).map((g) => ({
      group: g === "Sport" && sport ? nameOf(sport) : g,
      items: filtered.filter((e) => e.group === g),
    })).filter((s) => s.items.length > 0);
  }, [library, query, sport, nameOf]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  /** Con un esercizio appena creato passano anche quelli già selezionati. */
  const handleAdd = (created: LibraryExercise[] = []) => {
    const picked = [...library.filter((e) => selected.has(e.id)), ...created];
    if (picked.length === 0) return;
    onPick(picked);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Scegli dalla libreria</DialogTitle>
          <DialogDescription>
            Seleziona uno o più esercizi.{!sport && " Se scegli uno sport per la scheda, trovi anche i suoi esercizi specifici."}
          </DialogDescription>
        </DialogHeader>

        {creating ? (
          <Card className="p-4 border-border/60 bg-muted/30">
            <h3 className="mb-3 text-sm font-semibold">Nuovo esercizio</h3>
            <CustomExerciseForm
              initialName={query.trim()}
              submitLabel="Crea e aggiungi alla scheda"
              onCancel={() => setCreating(false)}
              onSaved={(created) => handleAdd([created])}
            />
          </Card>
        ) : (
          <Button type="button" variant="outline" className="justify-self-start gap-1.5" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> Crea nuovo esercizio
          </Button>
        )}

        <div className="space-y-4">
          <Input
            placeholder="Cerca esercizio…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          <ScrollArea className="h-[420px] pr-3">
            <div className="space-y-5">
              {grouped.map(({ group, items }) => (
                <div key={group}>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-display text-sm font-bold text-foreground">
                      {group}
                    </h4>
                    <Badge variant="secondary" className="bg-primary-soft text-primary border-0">
                      {items.length}
                    </Badge>
                  </div>
                  <div className="space-y-1">
                    {items.map((ex) => {
                      const checked = selected.has(ex.id);
                      return (
                        <div key={ex.id} className="flex items-center gap-1">
                        <label
                          className={cn(
                            "flex-1 flex items-center gap-3 px-3 py-2 rounded-md cursor-pointer transition-colors border border-border/60",
                            checked ? "bg-primary-soft border-primary/30" : "hover:bg-muted bg-card"
                          )}
                        >
                          <Checkbox checked={checked} onCheckedChange={() => toggle(ex.id)} />
                          <span className="text-sm text-foreground flex-1">{ex.name}</span>
                          {ex.custom && (
                            <Badge variant="outline" className="text-[10px] h-5">Custom</Badge>
                          )}
                        </label>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Preferito: ${ex.name}`}
                          aria-pressed={favorites.has(ex.name)}
                          onClick={() => favorites.toggle(ex.name)}
                        >
                          <Star className={cn("h-4 w-4", favorites.has(ex.name) && "fill-primary text-primary")} />
                        </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              {grouped.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Nessun esercizio trovato. Puoi crearlo con "Crea nuovo esercizio".
                </p>
              )}
            </div>
          </ScrollArea>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Annulla</Button>
          <Button
            onClick={() => handleAdd()}
            disabled={selected.size === 0}
            className="bg-primary hover:bg-primary/90"
          >
            Aggiungi {selected.size > 0 ? `(${selected.size})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
