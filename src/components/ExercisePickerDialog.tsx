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
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import {
  defaultExerciseLibrary,
  fetchCustomExercises,
  MUSCLE_GROUPS,
  type LibraryExercise,
} from "@/lib/exercises";

interface Props {
  trigger: React.ReactNode;
  onPick: (exercises: LibraryExercise[]) => void;
}

export function ExercisePickerDialog({ trigger, onPick }: Props) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [open, setOpen] = useState(false);
  const [library, setLibrary] = useState<LibraryExercise[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (open) {
      setSelected(new Set());
      setQuery("");
      setLibrary([...defaultExerciseLibrary]);
      if (userId) {
        fetchCustomExercises()
          .then((custom) => setLibrary([...defaultExerciseLibrary, ...custom]))
          .catch(() => {});
      }
    }
  }, [open, userId]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q ? library.filter((e) => e.name.toLowerCase().includes(q)) : library;
    return MUSCLE_GROUPS.map((g) => ({
      group: g,
      items: filtered.filter((e) => e.group === g),
    })).filter((s) => s.items.length > 0);
  }, [library, query]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAdd = () => {
    const picked = library.filter((e) => selected.has(e.id));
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
            Seleziona uno o più esercizi dalla libreria, divisi per gruppo muscolare.
          </DialogDescription>
        </DialogHeader>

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
                    <h4 className="font-display text-sm font-semibold text-foreground uppercase tracking-wider">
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
                        <label
                          key={ex.id}
                          className={cn(
                            "flex items-center gap-3 px-3 py-2 rounded-md cursor-pointer transition-colors border border-border/60",
                            checked ? "bg-primary-soft border-primary/30" : "hover:bg-muted bg-card"
                          )}
                        >
                          <Checkbox checked={checked} onCheckedChange={() => toggle(ex.id)} />
                          <span className="text-sm text-foreground flex-1">{ex.name}</span>
                          {ex.custom && (
                            <Badge variant="outline" className="text-[10px] h-5">Custom</Badge>
                          )}
                        </label>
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
          <Button variant="outline" onClick={() => setOpen(false)}>Annulla</Button>
          <Button
            onClick={handleAdd}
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
