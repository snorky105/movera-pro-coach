import { useState } from "react";
import { ClipboardPaste } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { parseExercises } from "@/lib/exercisePaste";
import { shortSets } from "@/lib/exerciseSearch";
import type { ExerciseForm } from "@/lib/workoutForm";

/** Più esercizi da un testo, uno per riga. Mostra come li ha capiti prima di aggiungerli. */
export function PasteExercisesDialog({ context, onAdd }: {
  context: Parameters<typeof parseExercises>[1];
  onAdd: (exercises: ExerciseForm[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const parsed = open ? parseExercises(text, context) : [];
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="gap-1.5">
          <ClipboardPaste className="h-4 w-4" /> Incolla elenco
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Incolla un elenco di esercizi</DialogTitle>
          <DialogDescription>Uno per riga. Serie, ripetizioni, recupero e RPE sono facoltativi.</DialogDescription>
        </DialogHeader>
        <Textarea
          rows={6}
          aria-label="Elenco di esercizi"
          placeholder={"Panca piana bilanciere 4x6-8 rec 2' RPE 8\nLeg curl 3x12\nPlank 3x45 sec"}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {parsed.length > 0 && (
          <section aria-label="Esercizi riconosciuti">
            <h3 className="mb-1 text-sm font-medium">Così li aggiungo</h3>
            <ul className="divide-y divide-border/60 text-sm">
              {parsed.map((e, i) => {
                const [g] = e.groups;
                return (
                  <li key={i} className="py-1.5">
                    <span className="font-medium">{e.exercise_name}</span>{" "}
                    <span className="text-muted-foreground">
                      {[shortSets(e), g.load && `${g.load} kg`, g.rest && `recupero ${g.rest}`, g.rpe && `RPE ${g.rpe}`, e.notes && `note: ${e.notes}`].filter(Boolean).join(", ")}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>Annulla</Button>
          <Button
            type="button"
            disabled={!parsed.length}
            onClick={() => {
              onAdd(parsed);
              setText("");
              setOpen(false);
            }}
          >
            Aggiungi {parsed.length > 0 && `(${parsed.length})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
