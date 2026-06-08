import { useState, useEffect } from "react";
import { format } from "date-fns";
import { it } from "date-fns/locale";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Plus, Trash2, Dumbbell, ArrowUp, ArrowDown, CalendarIcon, Users, BookOpen, Check, ChevronsUpDown } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { ExercisePickerDialog } from "@/components/ExercisePickerDialog";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { useAuth } from "@/hooks/useAuth";
import { defaultExerciseLibrary, fetchCustomExercises, MUSCLE_GROUPS, type LibraryExercise } from "@/lib/exercises";

export type Exercise = {
  id: string;
  name: string;
  sets: string;
  reps: string;
  rest: string;
  notes: string;
};

export type SchedaData = {
  name: string;
  description: string;
  exercises: Exercise[];
  athleteIds: string[];
  startDate?: string; // ISO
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
  initialData?: SchedaData;
  mode?: "create" | "edit";
  onSubmit?: (data: SchedaData) => void;
}

function ExerciseNameCombobox({
  value,
  onChange,
  library,
}: {
  value: string;
  onChange: (name: string) => void;
  library: LibraryExercise[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "w-full justify-between font-normal",
            !value && "text-muted-foreground"
          )}
        >
          <span className="truncate">{value || "Seleziona o cerca esercizio…"}</span>
          <ChevronsUpDown className="h-4 w-4 opacity-50 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0 bg-popover z-50" align="start">
        <Command>
          <CommandInput placeholder="Cerca esercizio…" />
          <CommandList className="max-h-72">
            <CommandEmpty>Nessun esercizio trovato.</CommandEmpty>
            {MUSCLE_GROUPS.map((g) => {
              const items = library.filter((e) => e.group === g);
              if (!items.length) return null;
              return (
                <CommandGroup key={g} heading={g}>
                  {items.map((ex) => (
                    <CommandItem
                      key={ex.id}
                      value={`${ex.name} ${g}`}
                      onSelect={() => {
                        onChange(ex.name);
                        setOpen(false);
                      }}
                    >
                      <Check
                        className={cn(
                          "h-4 w-4",
                          value === ex.name ? "opacity-100" : "opacity-0"
                        )}
                      />
                      <span className="flex-1 truncate">{ex.name}</span>
                      {ex.custom && (
                        <Badge variant="outline" className="text-[10px] h-5">Custom</Badge>
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
              );
            })}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export function NewSchedaDialog({ trigger, initialData, mode = "create", onSubmit }: Props) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [library, setLibrary] = useState<LibraryExercise[]>([...defaultExerciseLibrary]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [exercises, setExercises] = useState<Exercise[]>([emptyExercise()]);
  const [athleteIds, setAthleteIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState<Date | undefined>(undefined);
  const [realAthletes, setRealAthletes] = useState<{ id: string; full_name: string }[]>([]);
  const [athleteSearch, setAthleteSearch] = useState("");

  const hydrate = () => {
    if (initialData) {
      setName(initialData.name);
      setDescription(initialData.description);
      setExercises(initialData.exercises.length ? initialData.exercises : [emptyExercise()]);
      setAthleteIds(initialData.athleteIds || []);
      setStartDate(initialData.startDate ? new Date(initialData.startDate) : undefined);
    } else {
      setName("");
      setDescription("");
      setExercises([emptyExercise()]);
      setAthleteIds([]);
      setStartDate(undefined);
    }
    setAthleteSearch("");
  };

  useEffect(() => {
    if (open) {
      hydrate();
      if (userId) {
        fetchCustomExercises()
          .then((custom) => setLibrary([...defaultExerciseLibrary, ...custom]))
          .catch(() => setLibrary([...defaultExerciseLibrary]));
        supabase
          .from("athletes")
          .select("id, full_name")
          .eq("coach_id", userId)
          .order("created_at", { ascending: false })
          .then(({ data, error }) => {
            if (!error && data) setRealAthletes(data as { id: string; full_name: string }[]);
          });
      } else {
        setLibrary([...defaultExerciseLibrary]);
        setRealAthletes([]);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, userId]);

  const initialsOf = (name: string) =>
    name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join("") || "?";

  const updateEx = (id: string, patch: Partial<Exercise>) =>
    setExercises((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));

  const removeEx = (id: string) =>
    setExercises((prev) => (prev.length === 1 ? prev : prev.filter((e) => e.id !== id)));

  const moveEx = (idx: number, dir: -1 | 1) => {
    setExercises((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const addFromLibrary = (picked: LibraryExercise[]) => {
    const additions: Exercise[] = picked.map((p) => ({
      id: crypto.randomUUID(),
      name: p.name,
      sets: "",
      reps: "",
      rest: "",
      notes: "",
    }));
    setExercises((prev) => {
      // Remove leading empty placeholder if present
      const base = prev.length === 1 && !prev[0].name.trim() ? [] : prev;
      return [...base, ...additions];
    });
    toast({
      title: `${additions.length} esercizi aggiunti`,
      description: "Completa set, ripetizioni e recupero.",
    });
  };

  const toggleAthlete = (id: string) =>
    setAthleteIds((prev) => (prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]));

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
    onSubmit?.({
      name: name.trim(),
      description: description.trim(),
      exercises: valid,
      athleteIds,
      startDate: startDate ? startDate.toISOString() : undefined,
    });
    toast({
      title: mode === "edit" ? "Scheda aggiornata" : "Scheda creata",
      description: `"${name}" salvata · ${valid.length} esercizi · ${athleteIds.length} atleti`,
    });
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {mode === "edit" ? "Modifica scheda" : "Nuova scheda di allenamento"}
          </DialogTitle>
          <DialogDescription>
            Definisci nome, descrizione, esercizi (set, ripetizioni, recupero, note), assegna atleti e pianifica l'inizio.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-2">
          {/* Base info */}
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

          {/* Pianificazione */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-primary" />
              Data di inizio
            </Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "w-full md:w-[280px] justify-start text-left font-normal",
                    !startDate && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="h-4 w-4" />
                  {startDate ? format(startDate, "PPP", { locale: it }) : "Seleziona una data"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={startDate}
                  onSelect={setStartDate}
                  initialFocus
                  className={cn("p-3 pointer-events-auto")}
                />
              </PopoverContent>
            </Popover>
            {startDate && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs text-muted-foreground"
                onClick={() => setStartDate(undefined)}
              >
                Rimuovi data
              </Button>
            )}
          </div>

          {/* Atleti */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              Assegna ad atleti
              {athleteIds.length > 0 && (
                <Badge variant="secondary" className="bg-primary-soft text-primary border-0 ml-1">
                  {athleteIds.length} selezionati
                </Badge>
              )}
            </Label>
            <Card className="border-border/60 p-1">
              <div className="px-2 pt-2">
                <Input
                  placeholder="Cerca atleta…"
                  value={athleteSearch}
                  onChange={(e) => setAthleteSearch(e.target.value)}
                  className="h-8 text-sm"
                />
              </div>
              <ScrollArea className="h-40">
                <div className="p-2 space-y-1">
                  {realAthletes.length === 0 && (
                    <div className="px-3 py-6 text-center text-sm text-muted-foreground">
                      Nessun atleta nel roster.
                    </div>
                  )}
                  {realAthletes
                    .filter((a) =>
                      !athleteSearch.trim() ||
                      a.full_name.toLowerCase().includes(athleteSearch.trim().toLowerCase())
                    )
                    .map((a) => {
                      const checked = athleteIds.includes(a.id);
                      return (
                        <label
                          key={a.id}
                          className={cn(
                            "flex items-center gap-3 px-3 py-2 rounded-md cursor-pointer transition-colors",
                            checked ? "bg-primary-soft" : "hover:bg-muted"
                          )}
                        >
                          <Checkbox checked={checked} onCheckedChange={() => toggleAthlete(a.id)} />
                          <div className="h-7 w-7 rounded-full bg-accent-soft text-accent flex items-center justify-center text-xs font-semibold">
                            {initialsOf(a.full_name)}
                          </div>
                          <span className="text-sm text-foreground">{a.full_name}</span>
                        </label>
                      );
                    })}
                </div>
              </ScrollArea>
            </Card>
          </div>

          {/* Esercizi */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-lg font-semibold text-foreground flex items-center gap-2">
                <Dumbbell className="h-4 w-4 text-primary" />
                Esercizi ({exercises.length})
              </h3>
              <div className="flex items-center gap-2">
                <ExercisePickerDialog
                  onPick={addFromLibrary}
                  trigger={
                    <Button type="button" variant="outline" size="sm">
                      <BookOpen className="h-4 w-4" />
                      Da libreria
                    </Button>
                  }
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setExercises((p) => [...p, emptyExercise()])}
                >
                  <Plus className="h-4 w-4" />
                  Aggiungi
                </Button>
              </div>
            </div>

            <div className="space-y-3">
              {exercises.map((ex, idx) => (
                <Card key={ex.id} className="p-4 border-border/60">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                      Esercizio {idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => moveEx(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Sposta su"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => moveEx(idx, 1)}
                        disabled={idx === exercises.length - 1}
                        aria-label="Sposta giù"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => removeEx(ex.id)}
                        disabled={exercises.length === 1}
                        aria-label="Elimina esercizio"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Nome esercizio *</Label>
                      <ExerciseNameCombobox
                        value={ex.name}
                        onChange={(name) => updateEx(ex.id, { name })}
                        library={library}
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
            {mode === "edit" ? "Salva modifiche" : "Salva scheda"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
