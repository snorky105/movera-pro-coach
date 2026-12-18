import { useId, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from "lucide-react";
import { MuscleFields } from "@/components/plans/MuscleFields";
import { Field } from "@/components/plans/PlanFields";
import { PastLoad, SetsDetails, SetsInline } from "@/components/plans/SetsFields";
import { VideoFields } from "@/components/plans/VideoFields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { KINDS, type ExerciseKind } from "@/lib/effort";
import { applyToSets, splitSets, type ExerciseForm, type Issue, type SetsForm } from "@/lib/workoutForm";

type Props = {
  exercise: ExerciseForm;
  index: number;
  count: number;
  /** Il carico lo sceglie l'atleta: si indica solo nelle schede che scrive per sé. */
  withLoad: boolean;
  /** Errori e suggerimenti di questo esercizio. */
  issues: Issue[];
  onChange: (patch: Partial<ExerciseForm>) => void;
  onApplyToDay: () => void;
  onMove: (to: number) => void;
  onRemove: () => void;
};

/** Campi dentro "Dettagli": se uno è sbagliato il pannello si apre da solo. */
const DETAIL_FIELDS = ["rest", "rpe", "video"];

const extras = (g: SetsForm) =>
  [g.rest.trim() && `recupero ${g.rest.trim()}`, g.rpe.trim() && `RPE ${g.rpe.trim()}`, ...g.techniques].filter(Boolean).join(" · ");

/** Una riga con nome e prescrizione; tutto il resto sta in "Dettagli". */
export function ExerciseEditor({ exercise: e, index, count, withLoad, issues, onChange, onApplyToDay, onMove, onRemove }: Props) {
  const { kind, groups } = e;
  const [opened, setOpened] = useState(false);
  const panelId = useId();
  const errors = issues.filter((i) => i.level === "error");
  const open = opened || errors.some((i) => i.field && DETAIL_FIELDS.includes(i.field));
  const split = groups.length > 1;
  const issuesOf = (g: SetsForm) => errors.filter((i) => i.group === g.key);
  const patchSets = (key: string, patch: Partial<SetsForm>) =>
    onChange({ groups: groups.map((g) => (g.key === key ? { ...g, ...patch } : g)) });
  const summary = [
    ...groups.map((g, i) => extras(g) && `${split ? `Gruppo ${i + 1}: ` : ""}${extras(g)}`),
    e.notes.trim() && "con note",
    (e.videoUrl.trim() || e.videoPath) && "con video",
  ].filter(Boolean).join(" · ");

  return (
    <li aria-label={`${index + 1}. ${e.exercise_name.trim() || "Esercizio senza nome"}`} className="py-3 space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Input
          className="min-w-48 flex-1 font-medium aria-[invalid=true]:border-destructive"
          aria-label={`Esercizio ${index + 1}`}
          aria-invalid={errors.some((i) => i.field === "name") || undefined}
          value={e.exercise_name}
          // Con un altro nome la scelta dei muscoli non vale più.
          onChange={(ev) => onChange({ exercise_name: ev.target.value, muscle: null, secondary: null })}
        />
        <div className="space-y-1.5">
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
          <IconButton label="Sposta esercizio su" disabled={index === 0} onClick={() => onMove(index - 1)}>
            <ArrowUp className="h-4 w-4" />
          </IconButton>
          <IconButton label="Sposta esercizio giù" disabled={index === count - 1} onClick={() => onMove(index + 1)}>
            <ArrowDown className="h-4 w-4" />
          </IconButton>
          <IconButton label="Elimina esercizio" onClick={onRemove}>
            <Trash2 className="h-4 w-4" />
          </IconButton>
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

export function IconButton({ label, ...props }: { label: string } & React.ComponentProps<typeof Button>) {
  return <Button type="button" variant="ghost" size="icon" aria-label={label} title={label} {...props} />;
}
