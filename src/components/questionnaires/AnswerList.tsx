import { answerText, type Answers, type Question } from "@/lib/questionnaires";
import { cn } from "@/lib/utils";

/** Domande e risposte da leggere. Senza `answers` è l'anteprima delle sole domande. */
export function AnswerList({ questions, answers }: { questions: Question[]; answers?: Answers }) {
  return (
    <dl className="space-y-3 text-sm">
      {questions.map((q) => {
        if (q.kind === "section")
          return <div key={q.id} className="pt-3 first:pt-0"><dt className="font-display text-base font-bold">{q.label}</dt></div>;
        const text = answers && answerText(q, answers[q.id]);
        return (
          <div key={q.id}>
            <dt className={cn(answers && "text-muted-foreground")}>
              {q.label}
              {!answers && q.required && <span className="text-muted-foreground"> (obbligatoria)</span>}
            </dt>
            {answers ? (
              <dd className={cn("mt-0.5 whitespace-pre-line break-words", text === null ? "text-muted-foreground" : "font-medium")}>
                {text ?? "Nessuna risposta"}
              </dd>
            ) : (
              q.options.length > 0 && <dd className="text-muted-foreground">{q.options.join(", ")}</dd>
            )}
          </div>
        );
      })}
    </dl>
  );
}
