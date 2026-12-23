import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { draftKey, readDraft, removeDraft, storeDraft } from "@/lib/drafts";
import {
  answerForm, buildAnswers, isAnswered, questionCount, questionnairesKey, submitQuestionnaire,
  type AnswerForm, type Answers, type FormAnswer, type Question, type Questionnaire,
} from "@/lib/questionnaires";
import { cn } from "@/lib/utils";

const isForm = (value: unknown): value is AnswerForm => typeof value === "object" && value !== null && !Array.isArray(value);

/** Compilazione da parte dell'atleta. Ciò che scrive resta sul dispositivo finché non invia. */
export function QuestionnaireForm({ athleteId, item, previous, onDone }: {
  athleteId: string;
  item: Questionnaire;
  /** Risposte date in altri questionari dello stesso ruolo, per non riscriverle. */
  previous: Answers;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const key = draftKey(athleteId, `risposte:${item.id}`);
  const box = useRef<HTMLFormElement>(null);
  const [start] = useState(() => {
    const draft = readDraft(key, isForm);
    if (draft) return { form: draft.state, note: "Hai ripreso da dove eri rimasto." };
    if (item.submitted_at) return { form: answerForm(item.questions, item.answers), note: null };
    const form = answerForm(item.questions, previous);
    return { form, note: Object.keys(form).length ? "Abbiamo riportato le risposte che avevi già dato in un altro questionario. Controllale prima di inviare." : null };
  });
  const [form, setForm] = useState(start.form);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [kept, setKept] = useState(true);
  useEffect(() => {
    if (form !== start.form) setKept(storeDraft(key, { at: Date.now(), base: "", state: form }));
  }, [form, start, key]);

  const submit = useMutation({
    mutationFn: (answers: Answers) => submitQuestionnaire(item.id, answers),
    onSuccess: async () => {
      removeDraft(key);
      toast({ title: "Risposte inviate" });
      await queryClient.invalidateQueries({ queryKey: questionnairesKey(athleteId) });
      onDone();
    },
    onError: (e) => toast({ title: "Risposte non inviate", description: e.message, variant: "destructive" }),
  });
  const set = (id: string, value: FormAnswer) => {
    setForm((prev) => ({ ...prev, [id]: value }));
    setErrors(({ [id]: _, ...rest }) => rest);
  };
  const total = questionCount(item.questions);
  const done = item.questions.filter((x) => x.kind !== "section" && isAnswered(form[x.id])).length;
  const wrong = Object.keys(errors).length;

  return (
    <form
      ref={box}
      noValidate
      className="space-y-7"
      onSubmit={(e) => {
        e.preventDefault();
        const built = buildAnswers(item.questions, form);
        setErrors(built.errors);
        const first = item.questions.find((x) => built.errors[x.id]);
        if (!first) return submit.mutate(built.answers);
        const field = box.current?.querySelector<HTMLElement>(`[data-question="${first.id}"]`);
        field?.scrollIntoView?.({ block: "center" });
        field?.querySelector<HTMLElement>("input, textarea, button")?.focus({ preventScroll: true });
      }}
    >
      {item.intro && <p className="max-w-prose whitespace-pre-line text-sm text-muted-foreground">{item.intro}</p>}
      {start.note && <p className="rounded-md bg-primary-soft px-4 py-3 text-sm">{start.note}</p>}
      {item.questions.map((x) =>
        x.kind === "section" ? (
          <h2 key={x.id} className="border-t border-border pt-6 font-display text-xl font-bold first:border-0 first:pt-0">{x.label}</h2>
        ) : (
          <QuestionField key={x.id} question={x} value={form[x.id]} error={errors[x.id]} onChange={(v) => set(x.id, v)} />
        ),
      )}
      <div className="sticky bottom-[--tab-bar] z-10 -mx-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border bg-background px-4 py-3 sm:-mx-6 sm:px-6">
        <p className="min-w-0 flex-1 basis-40 text-sm text-muted-foreground" role={wrong ? "alert" : undefined}>
          {wrong ? (
            <span className="text-destructive">{wrong === 1 ? "Una risposta da completare" : `${wrong} risposte da completare`}</span>
          ) : (
            `${done} di ${total}${kept ? "" : ". Non chiudere: questo dispositivo non conserva le risposte"}`
          )}
        </p>
        <Button type="submit" disabled={submit.isPending}>{submit.isPending ? "Invio..." : "Invia risposte"}</Button>
      </div>
    </form>
  );
}

const PICK = "min-h-11 rounded-md border px-3.5 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
/** Scelte a pulsante: su telefono si toccano meglio di un elenco a tendina. */
function Picks({ options, value, onChange, label, className }: { options: string[]; value: string | undefined; onChange: (v: string) => void; label: string; className?: string }) {
  const at = options.indexOf(value ?? "");
  return (
    <div
      role="radiogroup"
      aria-labelledby={label}
      className={cn("flex flex-wrap gap-2", className)}
      onKeyDown={(e) => {
        const step = ["ArrowRight", "ArrowDown"].includes(e.key) ? 1 : ["ArrowLeft", "ArrowUp"].includes(e.key) ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const next = (Math.max(at, 0) + step + options.length) % options.length;
        onChange(options[next]);
        (e.currentTarget.children[next] as HTMLElement).focus();
      }}
    >
      {options.map((o, i) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={o === value}
          tabIndex={i === Math.max(at, 0) ? 0 : -1}
          className={cn(PICK, o === value ? "border-primary bg-primary-soft font-medium" : "border-input hover:bg-muted/50")}
          onClick={() => onChange(o)}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

function QuestionField({ question: x, value, error, onChange }: {
  question: Question;
  value: FormAnswer | undefined;
  error?: string;
  onChange: (value: FormAnswer) => void;
}) {
  const id = `domanda-${x.id}`;
  const text = typeof value === "string" ? value : "";
  const yesno = value && typeof value === "object" && !Array.isArray(value) ? value : undefined;
  const list = Array.isArray(value) ? value : [];
  const field = {
    id, value: text, "aria-invalid": !!error || undefined, "aria-describedby": error ? `${id}-errore` : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value),
  };
  const single = ["text", "long", "number", "date"].includes(x.kind);
  const Title = single ? "label" : "p";
  return (
    <div data-question={x.id} className="space-y-2">
      <div>
        <Title id={`${id}-testo`} {...(single && { htmlFor: id })} className="block text-sm font-medium">
          {x.label}{!x.required && <span className="font-normal text-muted-foreground"> (facoltativa)</span>}
        </Title>
        {x.help && <p className="mt-0.5 text-sm text-muted-foreground">{x.help}</p>}
      </div>
      {x.kind === "text" && <Input {...field} maxLength={300} />}
      {x.kind === "long" && <Textarea {...field} rows={3} maxLength={3000} />}
      {x.kind === "date" && <Input {...field} type="date" className="max-w-48" />}
      {x.kind === "number" && (
        <span className="flex items-center gap-2 text-sm">
          <Input {...field} inputMode="decimal" className="max-w-32" />{x.unit}
        </span>
      )}
      {x.kind === "scale" && <Picks label={`${id}-testo`} className="grid max-w-md grid-cols-5 text-center [&>button]:text-center" options={["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]} value={text} onChange={onChange} />}
      {x.kind === "choice" && <Picks label={`${id}-testo`} options={x.options} value={text} onChange={onChange} />}
      {x.kind === "multi" && (
        <div role="group" aria-labelledby={`${id}-testo`} className="flex flex-wrap gap-2">
          {x.options.map((o) => (
            <label key={o} className={cn(PICK, "flex cursor-pointer items-center gap-2.5", list.includes(o) ? "border-primary bg-primary-soft font-medium" : "border-input hover:bg-muted/50")}>
              <Checkbox checked={list.includes(o)} onCheckedChange={(on) => onChange(on ? [...list, o] : list.filter((v) => v !== o))} />
              {o}
            </label>
          ))}
        </div>
      )}
      {x.kind === "yesno" && (
        <>
          <Picks label={`${id}-testo`} options={["Sì", "No"]} value={yesno && (yesno.yes ? "Sì" : "No")} onChange={(v) => onChange({ yes: v === "Sì", detail: yesno?.detail ?? "" })} />
          {yesno?.yes && x.detail && (
            <label className="block space-y-1.5 pt-1">
              <span className="text-sm">{x.detail}</span>
              <Textarea rows={2} maxLength={1000} value={yesno.detail} onChange={(e) => onChange({ yes: true, detail: e.target.value })} />
            </label>
          )}
        </>
      )}
      {error && <p id={`${id}-errore`} className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
