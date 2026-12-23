import { useState } from "react";
import { LibraryPage } from "@/components/LibraryPage";
import { AnswerList } from "@/components/questionnaires/AnswerList";
import { QuestionnaireEditor } from "@/components/questionnaires/QuestionnaireEditor";
import { SendDialog } from "@/components/questionnaires/SendDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { useQuestionnaireTemplates } from "@/hooks/useQuestionnaireTemplates";
import { count } from "@/lib/numbers";
import { DEFAULTS, deleteQuestionnaireTemplate, questionCount, questionnaireTemplatesKey } from "@/lib/questionnaires";

/** Area del professionista: il questionario pronto di Movera e i propri. */
export default function Questionari() {
  const { user } = useAuth();
  const { type, ...query } = useQuestionnaireTemplates();
  const [standard, setStandard] = useState<"send" | "copy" | null>(null);
  const base = DEFAULTS[type];
  return (
    <>
      <LibraryPage
        title="Questionari"
        description="Fai compilare l'anamnesi ai tuoi atleti. Usa quella pronta, adattala o scrivi le tue domande."
        newLabel="Nuovo questionario"
        empty="Non hai ancora questionari tuoi."
        top={
          <Card role="article" aria-label={base.title} className="mb-8 p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold">{base.title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">Pronta all'uso, {count(questionCount(base.questions), "domanda", "domande")}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setStandard("send")}>Invia</Button>
                <Button size="sm" variant="outline" onClick={() => setStandard("copy")}>Personalizza</Button>
              </div>
            </div>
            <details className="mt-4">
              <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">Mostra domande</summary>
              <div className="mt-4"><AnswerList questions={base.questions} /></div>
            </details>
          </Card>
        }
        query={query}
        nameOf={(t) => t.title}
        summary={(t) => count(questionCount(t.questions), "domanda", "domande")}
        content={(t) => <AnswerList questions={t.questions} />}
        remove={{
          fn: deleteQuestionnaireTemplate, queryKey: questionnaireTemplatesKey(user?.id, type), title: "Eliminare il questionario?", done: "Questionario eliminato",
          warning: "Quelli già inviati, con le loro risposte, restano.",
        }}
        editor={(t, close) => <QuestionnaireEditor type={type} template={t} onClose={close} />}
        assignLabel="Invia"
        assign={(t, close) => <SendDialog content={t} onClose={close} />}
      />
      {standard === "send" && <SendDialog content={base} onClose={() => setStandard(null)} />}
      {standard === "copy" && <QuestionnaireEditor type={type} from={{ ...base, title: `${base.title} personalizzata` }} onClose={() => setStandard(null)} />}
    </>
  );
}
