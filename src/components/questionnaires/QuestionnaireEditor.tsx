import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import { DraftGate } from "@/components/plans/DraftGate";
import { IconButton } from "@/components/plans/ExerciseEditor";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { useDraft } from "@/hooks/useDraft";
import { toast } from "@/hooks/use-toast";
import type { AssignmentType } from "@/lib/assignments";
import { count } from "@/lib/numbers";
import {
  buildContent, contentForm, hasOptions, isContentForm, KINDS, MAX_QUESTIONS, newQuestion, questionCount, questionnaireTemplatesKey,
  saveQuestionnaireTemplate, type ContentForm, type Kind, type Question, type QuestionnaireContent, type QuestionnaireTemplate,
} from "@/lib/questionnaires";
import { moveItem } from "@/lib/workoutForm";

type Props = {
  type: AssignmentType;
  /** Da modificare. */
  template?: QuestionnaireTemplate;
  /** Contenuto da cui partire per uno nuovo. */
  from?: QuestionnaireContent;
  onClose: () => void;
};

export function QuestionnaireEditor(props: Props) {
  const { type, template, from, onClose } = props;
  return (
    <DraftGate
      scope={`questionario:${type}:${template?.id ?? (from ? "copia" : "nuovo")}`}
      saved={!!template}
      source={template}
      valid={isContentForm}
      describe={(f) => [f.title, count(questionCount(f.questions), "domanda", "domande")]}
      onClose={onClose}
    >
      {(draft) => <Editor {...props} {...draft} />}
    </DraftGate>
  );
}

function Editor({ type, template, from, onClose, ...stored }: Props & { storageKey: string; base: string; restored?: ContentForm }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const draft = useDraft<ContentForm>(() => contentForm(template ?? from), stored);
  const form = draft.state;
  const [open, setOpen] = useState<string | null>(template || from ? null : form.questions[0].id);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<ContentForm>, tag: string | null = null) => draft.update((f) => ({ ...f, ...patch }), tag);
  const setQuestion = (id: string, patch: Partial<Question>) =>
    draft.update((f) => ({ ...f, questions: f.questions.map((x) => (x.id === id ? { ...x, ...patch } : x)) }), `${id}:${Object.keys(patch)}`);
  const add = (question: Question, after = form.questions.length) => {
    set({ questions: [...form.questions.slice(0, after), question, ...form.questions.slice(after)] });
    setOpen(question.id);
  };

  const save = useMutation({
    mutationFn: (content: QuestionnaireContent) => saveQuestionnaireTemplate(template?.id ?? null, type, content),
    onSuccess: () => {
      draft.discard();
      toast({ title: "Questionario salvato" });
      onClose();
    },
    onError: (e) => toast({ title: "Questionario non salvato", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: questionnaireTemplatesKey(user?.id, type) }),
  });

  const full = form.questions.length >= MAX_QUESTIONS;
  return (
    <Dialog open onOpenChange={(next) => !next && !save.isPending && onClose()}>
      <DialogContent className="max-h-[94dvh] max-w-3xl overflow-y-auto" onInteractOutside={(e) => e.preventDefault()}>
        <form
          noValidate
          className="min-w-0 space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            const built = buildContent(form);
            setError(built.error ?? null);
            if (built.at !== undefined) setOpen(form.questions[built.at].id);
            if (built.content) save.mutate(built.content);
          }}
        >
          <DialogHeader>
            <DialogTitle>{template ? "Modifica questionario" : "Nuovo questionario"}</DialogTitle>
            <DialogDescription>
              Tocca una domanda per cambiarla. I questionari già inviati agli atleti restano come sono.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <Field label="Titolo" value={form.title} maxLength={120} placeholder="Anamnesi iniziale" onChange={(title) => set({ title }, "title")} />
            <label className="space-y-1.5">
              <span className="text-xs font-medium">Messaggio per l'atleta (facoltativo)</span>
              <Textarea rows={2} maxLength={1000} value={form.intro} onChange={(e) => set({ intro: e.target.value }, "intro")} />
            </label>
          </div>

          <ol className="divide-y divide-border border-y border-border" aria-label="Domande">
            {form.questions.map((x, i) => (
              <li key={x.id} className="py-2">
                <button
                  type="button"
                  aria-expanded={open === x.id}
                  className="flex min-h-11 w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => setOpen(open === x.id ? null : x.id)}
                >
                  <span className={`min-w-0 break-words text-sm ${x.kind === "section" ? "font-display text-base font-bold" : ""}`}>
                    {x.label.trim() || (x.kind === "section" ? "Sezione senza titolo" : "Domanda senza testo")}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {x.kind === "section" ? "Sezione" : KINDS[x.kind]}{x.required && ", obbligatoria"}
                  </span>
                </button>
                {open === x.id && (
                  <div className="space-y-4 px-2 pb-3 pt-2">
                    <QuestionFields question={x} onChange={(patch) => setQuestion(x.id, patch)} />
                    <div className="flex flex-wrap items-center gap-1">
                      <IconButton label="Sposta su" disabled={i === 0} onClick={() => set({ questions: moveItem(form.questions, i, i - 1) })}><ArrowUp /></IconButton>
                      <IconButton label="Sposta giù" disabled={i === form.questions.length - 1} onClick={() => set({ questions: moveItem(form.questions, i, i + 1) })}><ArrowDown /></IconButton>
                      <IconButton label="Duplica" disabled={full} onClick={() => add({ ...x, id: crypto.randomUUID() }, i + 1)}><Copy /></IconButton>
                      <IconButton label="Elimina domanda" onClick={() => set({ questions: form.questions.filter((o) => o !== x) })}><Trash2 /></IconButton>
                      <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={full} onClick={() => add(newQuestion("text"), i + 1)}>
                        <Plus /> Domanda qui sotto
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={full} onClick={() => add(newQuestion("text"))}><Plus /> Aggiungi domanda</Button>
            <Button type="button" variant="ghost" disabled={full} onClick={() => add(newQuestion("section"))}><Plus /> Aggiungi sezione</Button>
            {draft.canUndo && <Button type="button" variant="ghost" onClick={draft.undo}>Annulla l'ultima modifica</Button>}
          </div>

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Chiudi</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Salvataggio..." : "Salva questionario"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function QuestionFields({ question: x, onChange }: { question: Question; onChange: (patch: Partial<Question>) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field className="sm:col-span-2" label={x.kind === "section" ? "Titolo della sezione" : "Domanda"} value={x.label} maxLength={300} onChange={(label) => onChange({ label })} />
      <label className="space-y-1.5">
        <span className="text-xs font-medium">Tipo</span>
        <select
          className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base md:text-sm"
          value={x.kind}
          onChange={(e) => onChange({ kind: e.target.value as Kind })}
        >
          {Object.entries(KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </label>
      {x.kind === "number" && <Field label="Unità (facoltativa)" value={x.unit ?? ""} maxLength={20} placeholder="kg" onChange={(unit) => onChange({ unit })} />}
      {x.kind === "yesno" && <Field label="Se risponde sì, chiedi (facoltativo)" value={x.detail ?? ""} maxLength={200} placeholder="Quali?" onChange={(detail) => onChange({ detail })} />}
      {hasOptions(x.kind) && (
        <label className="space-y-1.5 sm:col-span-2">
          <span className="text-xs font-medium">Risposte tra cui scegliere, una per riga</span>
          <Textarea rows={4} value={x.options.join("\n")} onChange={(e) => onChange({ options: e.target.value.split("\n") })} />
        </label>
      )}
      {x.kind !== "section" && (
        <>
          <Field className="sm:col-span-2" label="Spiegazione (facoltativa)" value={x.help ?? ""} maxLength={300} onChange={(help) => onChange({ help })} />
          <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm">
            <Checkbox checked={x.required} onCheckedChange={(on) => onChange({ required: on === true })} />
            Risposta obbligatoria
          </label>
        </>
      )}
    </div>
  );
}
