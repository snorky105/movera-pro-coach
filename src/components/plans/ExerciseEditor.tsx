import { forwardRef, useId, useState } from "react";
import { ChevronDown, GripVertical, MoreHorizontal, Plus, Star, Trash2 } from "lucide-react";
import { ExerciseSearch } from "@/components/plans/ExerciseSearch";
import { MuscleFields } from "@/components/plans/MuscleFields";
import { Field } from "@/components/plans/PlanFields";
import { PastLoad, SetsDetails, SetsInline } from "@/components/plans/SetsFields";
import { VideoFields } from "@/components/plans/VideoFields";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ExerciseSearchData } from "@/hooks/useExerciseSearch";
import type { Reorder } from "@/hooks/useReorder";
import { KINDS, type ExerciseKind } from "@/lib/effort";
import { exerciseFrom, replaceExercise, type Defaults } from "@/lib/exerciseSearch";
import { applyToSets, splitSets, type ExerciseForm, type Issue, type SetsForm } from "@/lib/workoutForm";

type Props = {
  exercise: ExerciseForm;
  index: number;
  count: number;
  /** Il carico lo sceglie l'atleta: si indica solo nelle schede che scrive per sé. */
  withLoad: boolean;
  /** Errori e suggerimenti di questo esercizio. */
  issues: Issue[];
  search: ExerciseSearchData;
  /** Valori e tipo per un esercizio appena messo sulla riga. */
  proposed: { defaults: Defaults; defaultKind: ExerciseKind };
  onChange: (patch: Partial<ExerciseForm>) => void;
  /** Invio in un campo della riga: si passa al prossimo esercizio. */
  onNext: () => void;
  onApplyToDay: () => void;
  onDuplicate: () => void;
  reorder: Reorder;
  onRemove: () => void;
};

/** Campi dentro "Dettagli": se uno è sbagliato il pannello si apre da solo. */
const DETAIL_FIELDS = ["rest", "rpe", "video"];

const extras = (g: SetsForm) =>
  [g.rest.trim() && `recupero ${g.rest.trim()}`, g.rpe.trim() && `RPE ${g.rpe.trim()}`, ...g.techniques].filter(Boolean).join(" · ");

/** Una riga con nome e prescrizione; tutto il resto sta in "Dettagli". */
export function ExerciseEditor({ exercise: e, index, count, withLoad, issues, search, proposed, onChange, onNext, onApplyToDay, onDuplicate, reorder, onRemove }: Props) {
  const { kind, groups } = e;
  const [opened, setOpened] = useState(false);
  const panelId = useId();
  const errors = issues.filter((i) => i.level === "error");
  const open = opened || errors.some((i) => i.field && DETAIL_FIELDS.includes(i.field));
  const split = groups.length > 1;
  const issuesOf = (g: SetsForm) => errors.filter((i) => i.group === g.key);
  const patchSets = (key: string, patch: Partial<SetsForm>) =>
    onChange({ fresh: false, groups: groups.map((g) => (g.key === key ? { ...g, ...patch } : g)) });
  const summary = [
    ...groups.map((g, i) => extras(g) && `${split ? `Gruppo ${i + 1}: ` : ""}${extras(g)}`),
    e.notes.trim() && "con note",
    (e.videoUrl.trim() || e.videoPath) && "con video",
  ].filter(Boolean).join(" · ");

  return (
    <li
      aria-label={`${index + 1}. ${e.exercise_name.trim() || "Esercizio senza nome"}`}
      className={`py-3 space-y-2 ${reorder.rowClass(index)}`}
      onKeyDown={(ev) => {
        // Le finestre aperte dalla riga stanno altrove nella pagina: lì il tasto non vale.
        if (!(ev.ctrlKey || ev.metaKey) || ev.key.toLowerCase() !== "d" || !ev.currentTarget.contains(ev.target as Node)) return;
        ev.preventDefault();
        onDuplicate();
      }}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
        <IconButton
          label={`Riordina ${e.exercise_name.trim() || "esercizio"}: trascina, o usa le frecce su e giù`}
          className="w-7 shrink-0 cursor-grab touch-none text-muted-foreground"
          {...reorder.handle(index)}
        >
          <GripVertical className="h-4 w-4" />
        </IconButton>
        <ExerciseSearch
          className="min-w-48 flex-1"
          label={`Esercizio ${index + 1}`}
          search={search}
          invalid={errors.some((i) => i.field === "name")}
          value={e.exercise_name}
          // Con un altro nome la scelta dei muscoli non vale più.
          onChange={(exercise_name) => onChange({ exercise_name, muscle: null, secondary: null })}
          onPick={(option) => onChange(replaceExercise(e, exerciseFrom(option, proposed)))}
          onEnter={onNext}
        />
        <div
          className="space-y-1.5"
          onKeyDown={(ev) => {
            if (ev.key !== "Enter") return;
            ev.preventDefault();
            onNext();
          }}
        >
          {groups.map((g, i) => {
            const line = <SetsInline kind={kind} value={g} withLoad={withLoad} issues={issuesOf(g)} onChange={(patch) => patchSets(g.key, patch)} />;
            return split ? <fieldset key={g.key} aria-label={`Gruppo di serie ${i + 1}`}>{line}</fieldset> : <div key={g.key}>{line}</div>;
          })}
        </div>
        <div className="ml-auto flex items-center">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpened(!open)}
          >
            Dettagli <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton label={`Azioni per ${e.exercise_name.trim() || "esercizio"}`}>
                <MoreHorizontal className="h-4 w-4" />
              </IconButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onDuplicate}>Duplica</DropdownMenuItem>
              <DropdownMenuItem disabled={index === 0} onSelect={() => reorder.move(index, index - 1)}>Sposta su</DropdownMenuItem>
              <DropdownMenuItem disabled={index === count - 1} onSelect={() => reorder.move(index, index + 1)}>Sposta giù</DropdownMenuItem>
              <DropdownMenuItem className="text-destructive" onSelect={onRemove}>Elimina</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {!open && summary && <p className="text-sm text-muted-foreground">{summary}</p>}
      {!withLoad && groups.map((g) => g.load && <PastLoad key={g.key} value={g} onChange={(patch) => patchSets(g.key, patch)} />)}
      {issues.length > 0 && (
        <ul className="text-sm" aria-live="polite">
          {issues.map((i) => (
            <li key={`${i.group}${i.field}${i.text}`} className={i.level === "error" ? "text-destructive" : "text-muted-foreground"}>
              {i.level === "error" ? "Da correggere: " : "Suggerimento: "}{i.text}
            </li>
          ))}
        </ul>
      )}
      {open && (
        <div id={panelId} className="rounded-md bg-muted/50 p-4 space-y-4">
          {groups.map((g, i) => (
            <fieldset key={g.key} aria-label={split ? `Dettagli del gruppo ${i + 1}` : "Recupero, RPE e tecniche"} className="space-y-3">
              {split && <p className="text-sm font-medium">Gruppo di serie {i + 1}</p>}
              <SetsDetails value={g} issues={issuesOf(g)} onChange={(patch) => patchSets(g.key, patch)} />
              {split && (
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => onChange({ groups: applyToSets(e, g) })}>
                    Applica a tutte le serie
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="gap-1.5"
                    aria-label={`Elimina gruppo di serie ${i + 1}`}
                    onClick={() => onChange({ groups: groups.filter((x) => x.key !== g.key) })}
                  >
                    <Trash2 className="h-4 w-4" /> Elimina gruppo
                  </Button>
                </div>
              )}
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => onChange({ groups: splitSets(e) })}>
              <Plus className="h-4 w-4" /> Serie con parametri diversi
            </Button>
            {!split && count > 1 && (
              <Button type="button" variant="outline" size="sm" onClick={onApplyToDay}>Applica a tutto il giorno</Button>
            )}
            {e.exercise_name.trim() && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="gap-1.5"
                aria-pressed={search.favorites.has(e.exercise_name)}
                onClick={() => search.favorites.toggle(e.exercise_name)}
              >
                <Star className={`h-4 w-4 ${search.favorites.has(e.exercise_name) ? "fill-primary text-primary" : ""}`} /> Preferito
              </Button>
            )}
          </div>
          <div className="w-48 space-y-1.5">
            <span className="text-xs font-medium">Tipo</span>
            <Select value={kind} onValueChange={(v) => onChange({ kind: v as ExerciseKind })}>
              <SelectTrigger aria-label={`Tipo dell'esercizio ${index + 1}`}><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(KINDS).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <VideoFields name={e.exercise_name.trim()} value={e} onChange={onChange} />
          <MuscleFields exercise={e} index={index} onChange={onChange} />
          <Field label="Note" value={e.notes} onChange={(notes) => onChange({ notes })} />
        </div>
      )}
    </li>
  );
}

type IconButtonProps = { label: string } & React.ComponentPropsWithoutRef<typeof Button>;
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(({ label, ...props }, ref) => (
  <Button ref={ref} type="button" variant="ghost" size="icon" aria-label={label} title={label} {...props} />
));
IconButton.displayName = "IconButton";
