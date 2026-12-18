import { Copy, GripVertical, Plus, Trash2 } from "lucide-react";
import { IconButton } from "@/components/plans/ExerciseEditor";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { useReorder } from "@/hooks/useReorder";
import { copyBlock, countExercises, isEmptyDay, moveItem, newBlock, withDays, type BlockForm, type Issue } from "@/lib/workoutForm";

type Props = {
  blocks: BlockForm[];
  issues: Issue[];
  onChange: (change: (blocks: BlockForm[]) => BlockForm[], tag?: string) => void;
  /** Copia da un modello o da un'altra scheda. */
  children?: React.ReactNode;
};

/** Quanti giorni ha la scheda e come si chiamano. */
export function DaysStep({ blocks, issues, onChange, children }: Props) {
  const reorder = useReorder<HTMLOListElement>((from, to) => onChange((p) => moveItem(p, from, to)));
  // Non si scende sotto l'ultimo giorno che ha già qualcosa dentro.
  const least = blocks.reduce((n, b, i) => (isEmptyDay(b) ? n : i + 1), 1);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div role="group" aria-labelledby="quanti-giorni">
          <p id="quanti-giorni" className="mb-2 text-sm font-medium">Quanti giorni di allenamento?</p>
          <div className="flex flex-wrap gap-1.5">
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <Button
                key={n}
                type="button"
                size="icon"
                variant={blocks.length === n ? "default" : "outline"}
                aria-pressed={blocks.length === n}
                aria-label={n === 1 ? "1 giorno" : `${n} giorni`}
                disabled={n < least}
                onClick={() => onChange((p) => withDays(p, n))}
              >
                {n}
              </Button>
            ))}
          </div>
        </div>
        {children}
      </div>
      <ol ref={reorder.listRef} className="divide-y divide-border/60">
        {blocks.map((b, i) => (
          <li key={b.key} className={`flex items-end gap-2 py-3 ${reorder.rowClass(i)}`}>
            <IconButton
              label={`Riordina ${b.title.trim() || "giorno"}: trascina, o usa le frecce su e giù`}
              className="w-7 shrink-0 cursor-grab touch-none text-muted-foreground"
              {...reorder.handle(i)}
            >
              <GripVertical className="h-4 w-4" />
            </IconButton>
            <Field
              className="min-w-0 flex-1"
              label={`Nome del giorno ${i + 1}`}
              placeholder="Es. Gambe"
              maxLength={120}
              error={issues.find((x) => x.block === b.key && x.field === "title")?.text}
              value={b.title}
              onChange={(title) => onChange((p) => p.map((x) => (x.key === b.key ? { ...x, title } : x)), `titolo-${b.key}`)}
            />
            <span className="hidden w-24 pb-2.5 text-sm text-muted-foreground sm:block">{countExercises(b.exercises.length)}</span>
            <IconButton label={`Duplica ${b.title.trim() || "giorno"}`} onClick={() => onChange((p) => [...p, copyBlock(b, p.length + 1)])}>
              <Copy className="h-4 w-4" />
            </IconButton>
            <IconButton
              label={`Elimina ${b.title.trim() || "giorno"}`}
              disabled={blocks.length === 1}
              onClick={() => onChange((p) => p.filter((x) => x.key !== b.key))}
            >
              <Trash2 className="h-4 w-4" />
            </IconButton>
          </li>
        ))}
      </ol>
      <Button type="button" variant="outline" className="gap-1.5" onClick={() => onChange((p) => [...p, newBlock(p.length + 1)])}>
        <Plus className="h-4 w-4" /> Aggiungi giorno
      </Button>
    </div>
  );
}
