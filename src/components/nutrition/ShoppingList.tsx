import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/hooks/use-toast";
import type { usePlanDays } from "@/hooks/usePlanDays";
import { formatDate } from "@/lib/dates";
import { isEmptyMeal } from "@/lib/nutrition";
import { fetchChecked, formatGrams, saveChecked, shoppingKey, shoppingList } from "@/lib/shoppingList";

/** Cosa comprare per i giorni indicati. Si salvano solo le spunte, che vede soltanto l'atleta. */
export function ShoppingList({ athleteId, monday, days }: {
  athleteId: string;
  /** La settimana a cui appartengono le spunte. */
  monday: string;
  days: ReturnType<typeof usePlanDays>["resolved"];
}) {
  const queryClient = useQueryClient();
  const queryKey = shoppingKey(athleteId, monday);
  const { data: checked = [], isPending, error } = useQuery({ queryKey, queryFn: () => fetchChecked(athleteId, monday) });
  const { mutate } = useMutation({
    mutationFn: (next: string[]) => saveChecked(athleteId, monday, next),
    // Una alla volta: due spunte rapide non devono sovrascriversi.
    scope: { id: `shopping-${monday}` },
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, next);
    },
    onError: (e) => {
      toast({ title: "Spunta non salvata", description: e.message, variant: "destructive" });
      queryClient.invalidateQueries({ queryKey });
    },
  });
  const meals = days.flatMap((d) => d.match?.day.meals.filter((m) => !isEmptyMeal(m)) ?? []);
  const { groups, uncounted } = shoppingList(meals);
  const all = groups.flatMap((g) => g.items);
  const done = all.filter((i) => checked.includes(i.key)).length;
  // Si parte dalla versione più recente, anche se la pagina non si è ancora ridisegnata.
  const toggle = (key: string) => {
    const now = queryClient.getQueryData<string[]>(queryKey) ?? [];
    mutate(now.includes(key) ? now.filter((k) => k !== key) : [...now, key]);
  };

  if (error) return <p className="text-sm text-destructive">Lista non caricata: {error.message}</p>;
  if (!all.length)
    return (
      <p className="py-6 text-sm text-muted-foreground">
        Nessun alimento da sommare: i pasti di questi giorni sono liberi o scritti a parole.
      </p>
    );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Da {formatDate(days[0].date, "EEEE d")} a {formatDate(days[days.length - 1].date, "EEEE d MMMM")}. Presi {done} di {all.length}.
        </p>
        {done > 0 && <Button size="sm" variant="ghost" onClick={() => mutate([])}>Togli le spunte</Button>}
      </div>
      <div className="gap-x-10 sm:columns-2">
        {groups.map(({ category, items }) => (
          <section key={category} aria-label={category} className="mb-5 break-inside-avoid">
            <h4 className="mb-1 font-display font-bold">{category}</h4>
            <ul className="divide-y divide-border/60 border-y border-border/60">
              {items.map((i) => {
                const on = checked.includes(i.key);
                return (
                  <li key={i.key}>
                    <label className={`flex cursor-pointer items-center gap-3 py-2.5 text-sm ${on ? "text-muted-foreground line-through" : ""}`}>
                      <Checkbox checked={on} disabled={isPending} onCheckedChange={() => toggle(i.key)} />
                      <span className="flex-1">{i.name}</span>
                      <span className="tabular-nums">{formatGrams(i.grams)}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Pesi a crudo e senza scarti. Sono contati i pasti principali, non le alternative e i sostituti.
        {uncounted > 0 && ` ${uncounted === 1 ? "Un pasto libero o scritto a parole non è contato." : `${uncounted} pasti liberi o scritti a parole non sono contati.`}`}
      </p>
    </div>
  );
}
