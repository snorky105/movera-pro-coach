import { useRef, useState } from "react";
import { BookOpen, Copy } from "lucide-react";
import { ExercisePickerDialog } from "@/components/ExercisePickerDialog";
import { ExerciseEditor } from "@/components/plans/ExerciseEditor";
import { ExerciseSearch } from "@/components/plans/ExerciseSearch";
import { PasteExercisesDialog } from "@/components/plans/PasteExercisesDialog";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import type { ExerciseSearchData } from "@/hooks/useExerciseSearch";
import { useReorder } from "@/hooks/useReorder";
import type { ExerciseKind } from "@/lib/effort";
import { exerciseFrom, type Defaults } from "@/lib/exerciseSearch";
import { normalizeName } from "@/lib/muscles";
import { formatMinutes, sessionMinutes } from "@/lib/training";
import { applyToDay, copyExercise, draftExercises, moveItem, type BlockForm, type ExerciseForm, type Issue } from "@/lib/workoutForm";

type Change = (exercises: ExerciseForm[]) => ExerciseForm[];
type Props = {
  block: BlockForm;
  sport: string | null;
  withLoad: boolean;
  issues: Issue[];
  search: ExerciseSearchData;
  proposed: { defaults: Defaults; defaultKind: ExerciseKind };
  onDefaults: (patch: Partial<Defaults>) => void;
  onChange: (change: Change, tag?: string) => void;
  /** Esito di un caricamento: non è una modifica da annullare. */
  onAmend: (change: Change) => void;
  onNotes: (notes: string) => void;
  onDuplicate: () => void;
};

const DEFAULT_FIELDS: [keyof Defaults, string, string][] = [
  ["sets", "Serie", "3"],
  ["reps", "Ripetizioni", "8-10"],
  ["rest", "Recupero", "90s"],
  ["rpe", "RPE", "1-10"],
];

const describeDefaults = ({ sets, reps, rest, rpe }: Defaults) =>
  [sets && reps ? `${sets} x ${reps}` : sets ? `${sets} serie` : reps, rest && `recupero ${rest}`, rpe && `RPE ${rpe}`]
    .filter(Boolean)
    .join(", ") || "nessun valore proposto";

/** Gli esercizi di un giorno. */
export function DayEditor({
  block, sport, withLoad, issues, search, proposed, onDefaults, onChange, onAmend, onNotes, onDuplicate,
}: Props) {
  const { exercises } = block;
  const [adding, setAdding] = useState("");
  const addField = useRef<HTMLInputElement>(null);
  const reorder = useReorder<HTMLOListElement>((from, to) => onChange((p) => moveItem(p, from, to)));
  const minutes = sessionMinutes(draftExercises(block));
  // Su telefono aprirebbe subito la tastiera, coprendo la pagina.
  const [focusFirst] = useState(() => !exercises.length && !window.matchMedia("(pointer: coarse)").matches);

  const add = (added: ExerciseForm[]) => onChange((p) => [...p, ...added]);
  const patch = (key: string, over: Partial<ExerciseForm>) => {
    const change: Change = (p) => p.map((e) => (e.key === key ? { ...e, ...over } : e));
    if ("uploading" in over) onAmend(change);
    else onChange(change, `${key}-${Object.keys(over).join()}`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-lg font-bold">{block.title.trim() || "Giorno senza nome"}</h3>
          {minutes !== null && <p className="text-sm text-muted-foreground">Durata stimata: circa {formatMinutes(minutes)}</p>}
        </div>
        <Button type="button" size="sm" variant="ghost" className="gap-1.5" onClick={onDuplicate}>
          <Copy className="h-4 w-4" /> Duplica giorno
        </Button>
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">
          Nuovi esercizi di forza: {describeDefaults(proposed.defaults)}
        </summary>
        <fieldset className="mt-3 grid max-w-lg grid-cols-2 gap-3 sm:grid-cols-4">
          <legend className="sr-only">Valori proposti per i nuovi esercizi</legend>
          {DEFAULT_FIELDS.map(([key, label, placeholder]) => (
            <Field
              key={key}
              label={`${label} di partenza`}
              placeholder={placeholder}
              value={proposed.defaults[key]}
              onChange={(v) => onDefaults({ [key]: v })}
            />
          ))}
        </fieldset>
      </details>

      <ol
        ref={reorder.listRef}
        aria-label={`Esercizi di ${block.title.trim() || "questo giorno"}`}
        className="divide-y divide-border/60 border-y border-border/60 empty:hidden"
      >
        {exercises.map((e, i) => (
          <ExerciseEditor
            key={e.key}
            exercise={e}
            index={i}
            count={exercises.length}
            withLoad={withLoad}
            issues={issues.filter((x) => x.exercise === e.key)}
            search={search}
            proposed={proposed}
            reorder={reorder}
            onChange={(over) => patch(e.key, over)}
            onNext={() => addField.current?.focus()}
            onApplyToDay={() => onChange((p) => applyToDay(p, e))}
            onDuplicate={() => onChange((p) => p.flatMap((x) => (x.key === e.key ? [x, copyExercise(x)] : [x])))}
            onRemove={() => onChange((p) => p.filter((x) => x.key !== e.key))}
          />
        ))}
      </ol>

      <ExerciseSearch
        label="Aggiungi esercizio"
        placeholder="Cerca o scrivi un esercizio, poi Invio"
        search={search}
        suggest
        autoFocus={focusFirst}
        inputRef={addField}
        value={adding}
        onChange={setAdding}
        onPick={(option) => {
          add([exerciseFrom(option, proposed)]);
          setAdding("");
        }}
      />
      <div className="flex flex-wrap gap-2">
        <ExercisePickerDialog
          sport={sport}
          trigger={
            <Button type="button" size="sm" variant="outline" className="gap-1.5">
              <BookOpen className="h-4 w-4" /> Dalla libreria
            </Button>
          }
          onPick={(picked) =>
            add(picked.map((e) => exerciseFrom({ name: e.name, library: e, recent: search.recents.get(normalizeName(e.name)) }, proposed)))
          }
        />
        <PasteExercisesDialog context={{ ...proposed, index: search.index, withLoad }} onAdd={add} />
      </div>
      <p className="hidden text-xs text-muted-foreground md:block">
        Invio passa al prossimo esercizio. Ctrl+D duplica la riga. Ctrl+Z annulla.
      </p>
      <Field label="Note del giorno" value={block.notes} onChange={onNotes} />
    </div>
  );
}
