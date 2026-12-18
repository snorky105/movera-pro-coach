import { useState } from "react";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { addTechnique, TECHNIQUE_MAX, TECHNIQUE_NOTE_MAX, TECHNIQUES, TECHNIQUES_MAX } from "@/lib/techniques";

type Value = { techniques: string[]; techniqueNote: string };

/** Tecniche di intensità: dall'elenco o scritte a mano, con una nota libera. */
export function TechniqueFields({ techniques, techniqueNote, onChange }: Value & { onChange: (patch: Partial<Value>) => void }) {
  const [custom, setCustom] = useState("");
  const full = techniques.length >= TECHNIQUES_MAX;
  const names = [...TECHNIQUES, ...techniques.filter((t) => !(TECHNIQUES as readonly string[]).includes(t))];
  const add = () => {
    onChange({ techniques: addTechnique(techniques, custom) });
    setCustom("");
  };
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted-foreground">
        Tecniche di intensità: {techniques.length ? techniques.join(", ") : "nessuna"}
      </summary>
      <div className="mt-3 space-y-3">
        <fieldset>
          <legend className="sr-only">Tecniche di intensità</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            {names.map((t) => {
              const checked = techniques.includes(t);
              return (
                <label key={t} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    className="accent-primary"
                    checked={checked}
                    disabled={!checked && full}
                    onChange={() => onChange({ techniques: checked ? techniques.filter((x) => x !== t) : [...techniques, t] })}
                  />
                  {t}
                </label>
              );
            })}
          </div>
        </fieldset>
        <div className="flex items-end gap-2 max-w-sm" data-own-undo>
          <Field
            className="flex-1"
            label="Altra tecnica"
            maxLength={TECHNIQUE_MAX}
            value={custom}
            onChange={setCustom}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              add();
            }}
          />
          <Button type="button" variant="outline" disabled={!custom.trim() || full} onClick={add}>Aggiungi tecnica</Button>
        </div>
        <Field
          label="Nota sulla tecnica"
          placeholder="Es. solo nell'ultima serie, togli il 20% due volte"
          maxLength={TECHNIQUE_NOTE_MAX}
          value={techniqueNote}
          onChange={(note) => onChange({ techniqueNote: note })}
        />
      </div>
    </details>
  );
}
