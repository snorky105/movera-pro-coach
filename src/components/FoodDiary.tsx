import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { MacroFields } from "@/components/plans/MacroFields";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { usePlanDays } from "@/hooks/usePlanDays";
import { useToday } from "@/hooks/useToday";
import { toast } from "@/hooks/use-toast";
import { addDays, formatDate } from "@/lib/dates";
import { deleteFoodEntry, fetchFoodDiary, foodDiaryKey, saveFoodEntry, type FoodEntry, type FoodValues } from "@/lib/foodDiary";
import { macroForm, macroText, parseMacros, sumMacros } from "@/lib/macros";
import type { PlanDay } from "@/lib/nutrition";
import { fetchNutritionPlans, MEAL_LABELS, plansKey, type MealType } from "@/lib/plans";

const NO_DAYS: PlanDay[] = [];

/** Diario alimentare: l'atleta scrive un giorno alla volta, i professionisti leggono settimane intere. */
export function FoodDiary({ athleteId, editable = false }: { athleteId: string; editable?: boolean }) {
  const today = useToday();
  const span = editable ? 1 : 7;
  // Giorni indietro rispetto a oggi: a mezzanotte la vista avanza da sola.
  const [back, setBack] = useState(0);
  const last = addDays(today, -back);
  const first = addDays(last, 1 - span);
  const [editing, setEditing] = useState<FoodEntry | "new" | null>(null);

  const { data, isPending, error } = useQuery({
    queryKey: [...foodDiaryKey(athleteId), first, last],
    queryFn: () => fetchFoodDiary(athleteId, first, last),
  });
  const plans = useQuery({
    queryKey: plansKey("nutrition_plans", athleteId),
    queryFn: () => fetchNutritionPlans(athleteId),
  });
  // Il target vale per oggi: i giorni passati potevano seguire un altro piano.
  const plan = plans.data?.find((p) => p.status === "active");
  const now = useMemo(() => [today], [today]);
  const { resolved } = usePlanDays(athleteId, plan?.days ?? NO_DAYS, now);
  const target = resolved[0]?.match?.day ?? plan;
  const days = Array.from({ length: span }, (_, i) => addDays(last, -i));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label={editable ? "Giorno precedente" : "Settimana precedente"} onClick={() => setBack(back + span)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <p className="text-sm font-medium text-center min-w-40" aria-live="polite">
            {editable
              ? back === 0 ? "Oggi" : formatDate(last, "EEEE d MMMM")
              : `${formatDate(first, "d MMM")} - ${formatDate(last, "d MMM yyyy")}`}
          </p>
          <Button
            variant="ghost"
            size="icon"
            aria-label={editable ? "Giorno successivo" : "Settimana successiva"}
            disabled={back === 0}
            onClick={() => setBack(Math.max(0, back - span))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        {editable && (
          <Button className="gap-1.5" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Aggiungi pasto
          </Button>
        )}
      </div>

      {error ? (
        <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>
      ) : isPending ? (
        <Skeleton className="h-60" />
      ) : data.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {editable ? "Nessun pasto annotato in questo giorno." : "Nessun pasto annotato in questa settimana."}
        </p>
      ) : (
        days.map((day) => {
          const entries = data.filter((e) => e.entry_date === day);
          if (!entries.length) return null;
          const uncounted = entries.filter((e) => e.kcal === null).length;
          return (
            <section key={day} aria-label={formatDate(day)}>
              <Card className="p-6 border-border/60">
                <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 mb-3">
                  <h3 className="font-display font-bold first-letter:uppercase">{formatDate(day, "EEEE d MMMM")}</h3>
                  <div className="text-sm tabular-nums sm:text-right">
                    <p>{macroText(sumMacros(entries)) || "Calorie non indicate"}</p>
                    {uncounted > 0 && uncounted < entries.length && (
                      <p className="text-xs text-muted-foreground">
                        {uncounted === 1 ? "1 pasto senza calorie" : `${uncounted} pasti senza calorie`}
                      </p>
                    )}
                    {target && day === today && (
                      <p className="text-xs text-muted-foreground">
                        Obiettivo: {macroText({ ...target, kcal: target.kcal_target }) || "non impostato"}
                      </p>
                    )}
                  </div>
                </div>
                <ul className="divide-y divide-border/60 border-t border-border/60">
                  {entries.map((e) => (
                    <li key={e.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-muted-foreground">{MEAL_LABELS[e.meal_type]}</p>
                        <p className="text-sm whitespace-pre-line break-words">{e.description}</p>
                        <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">{macroText(e)}</p>
                      </div>
                      {editable && <EntryActions athleteId={athleteId} entry={e} onEdit={() => setEditing(e)} />}
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          );
        })
      )}
      {editing && (
        <EntryDialog
          athleteId={athleteId}
          day={editing === "new" ? last : editing.entry_date}
          entry={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function EntryActions({ athleteId, entry, onEdit }: { athleteId: string; entry: FoodEntry; onEdit: () => void }) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () => deleteFoodEntry(entry.id),
    onError: (e) => toast({ title: "Pasto non eliminato", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: foodDiaryKey(athleteId) }),
  });
  return (
    <div className="flex gap-2">
      <Button size="sm" variant="outline" onClick={onEdit}>Modifica</Button>
      <ConfirmButton
        size="sm"
        variant="ghost"
        disabled={remove.isPending}
        title="Eliminare il pasto?"
        description={`"${entry.description.slice(0, 80)}" verrà tolto dal diario.`}
        confirmLabel="Elimina"
        onConfirm={() => remove.mutate()}
      >
        Elimina
      </ConfirmButton>
    </div>
  );
}

function EntryDialog({ athleteId, day, entry, onClose }: {
  athleteId: string;
  day: string;
  entry?: FoodEntry;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [meal, setMeal] = useState<MealType>(entry?.meal_type ?? "breakfast");
  const [description, setDescription] = useState(entry?.description ?? "");
  const [macros, setMacros] = useState(() => macroForm(entry?.kcal, entry));
  const save = useMutation({
    mutationFn: (values: FoodValues) => saveFoodEntry(athleteId, day, entry?.id ?? null, values),
    onSuccess: () => {
      toast({ title: "Pasto salvato" });
      queryClient.invalidateQueries({ queryKey: foodDiaryKey(athleteId) });
      onClose();
    },
    onError: (e) => toast({ title: "Pasto non salvato", description: e.message, variant: "destructive" }),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const { values, error } = parseMacros(macros, MEAL_LABELS[meal]);
    const problem = description.trim() ? error : "Scrivi cosa hai mangiato.";
    if (problem) {
      toast({ title: "Controlla i dati", description: problem, variant: "destructive" });
      return;
    }
    save.mutate({ meal_type: meal, description: description.trim(), ...values });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{entry ? "Modifica pasto" : "Aggiungi pasto"}</DialogTitle>
          <DialogDescription>{formatDate(day, "EEEE d MMMM")}. Calorie e macro sono facoltativi.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="food-meal" className="text-xs">Pasto</Label>
            <Select value={meal} onValueChange={(v) => setMeal(v as MealType)}>
              <SelectTrigger id="food-meal"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(MEAL_LABELS).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="food-description" className="text-xs">Cosa hai mangiato</Label>
            <Textarea
              id="food-description"
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <MacroFields value={macros} onChange={(p) => setMacros((prev) => ({ ...prev, ...p }))} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Annulla</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Salvataggio..." : "Salva pasto"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
