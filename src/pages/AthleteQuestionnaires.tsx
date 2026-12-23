import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LoadError } from "@/components/LoadError";
import { Page } from "@/components/Page";
import { PageHeader } from "@/components/PageHeader";
import { AnswerList } from "@/components/questionnaires/AnswerList";
import { QuestionnaireForm } from "@/components/questionnaires/QuestionnaireForm";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/dates";
import { draftKey, removeDraft } from "@/lib/drafts";
import { count } from "@/lib/numbers";
import { deleteQuestionnaire, fetchQuestionnaires, questionCount, questionnairesKey, type Answers, type Questionnaire } from "@/lib/questionnaires";

const HOME = "/app/atleta/questionari";
const sender = (x: Questionnaire) => x.professional?.full_name || (x.type === "coaching" ? "il tuo coach" : "il tuo nutrizionista");

/** Area atleta: i questionari ricevuti e, con un id nell'indirizzo, quello da compilare. */
export default function AthleteQuestionnaires() {
  const { user } = useAuth();
  const { id } = useParams();
  const { data, error } = useQuery({
    queryKey: questionnairesKey(user?.id),
    queryFn: () => fetchQuestionnaires(user!.id),
    enabled: !!user,
  });
  const item = id ? data?.find((x) => x.id === id) : undefined;
  if (error) return <Page width="narrow"><LoadError error={error} /></Page>;
  if (!data || !user) return <Page width="narrow"><Skeleton className="h-60" /></Page>;
  if (id && item) {
    // Solo tra questionari dello stesso ruolo: ciò che sa il nutrizionista non deve arrivare al coach senza volerlo.
    // Dal più vecchio al più recente: a parità di domanda vale l'ultima risposta.
    const previous: Answers = Object.assign({}, ...data.filter((x) => x.submitted_at && x.id !== id && x.type === item.type).reverse().map((x) => x.answers));
    return <One key={id} athleteId={user.id} item={item} previous={previous} />;
  }
  const waiting = data.filter((x) => !x.submitted_at);
  const done = data.filter((x) => x.submitted_at);
  return (
    <Page width="narrow">
      <PageHeader title="Questionari" description="Quelli che ti mandano il coach e il nutrizionista. Le risposte le legge solo chi te li ha mandati." />
      {id && <p className="mb-5 text-sm">Questo questionario non c'è più: potrebbe essere stato ritirato.</p>}
      {!data.length && <p className="py-10 text-center text-sm text-muted-foreground">Nessun questionario ricevuto.</p>}
      {[{ title: "Da compilare", list: waiting }, { title: "Compilati", list: done }].map(({ title, list }) => list.length > 0 && (
        <section key={title} className="mb-8">
          <h2 className="mb-3 font-display text-lg font-bold">{title}</h2>
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {list.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="break-words font-medium">{x.title}</p>
                  <p className="text-sm text-muted-foreground">
                    Da {sender(x)}, {x.submitted_at ? `compilato il ${formatDate(x.submitted_at)}` : count(questionCount(x.questions), "domanda", "domande")}
                  </p>
                </div>
                <Button size="sm" variant={x.submitted_at ? "outline" : "default"} asChild>
                  <Link to={`${HOME}/${x.id}`} aria-label={`${x.submitted_at ? "Rivedi" : "Compila"} ${x.title}`}>{x.submitted_at ? "Rivedi" : "Compila"}</Link>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Page>
  );
}

function One({ athleteId, item, previous }: { athleteId: string; item: Questionnaire; previous: Answers }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(!item.submitted_at);
  const remove = useMutation({
    mutationFn: () => deleteQuestionnaire(item.id),
    onSuccess: () => {
      removeDraft(draftKey(athleteId, `risposte:${item.id}`));
      toast({ title: "Questionario eliminato" });
      navigate(HOME, { replace: true });
    },
    onError: (e) => toast({ title: "Questionario non eliminato", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: questionnairesKey(athleteId) }),
  });
  return (
    <Page width="narrow">
      <Link to={HOME} className="mb-2 inline-flex min-h-9 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Questionari
      </Link>
      <PageHeader title={item.title} description={`Da ${sender(item)}${item.submitted_at ? `, compilato il ${formatDate(item.submitted_at)}` : ""}`}>
        {!editing && (
          <>
            <Button variant="outline" onClick={() => setEditing(true)}>Correggi le risposte</Button>
            <ConfirmButton
              variant="ghost"
              disabled={remove.isPending}
              title="Eliminare le tue risposte?"
              description="Spariscono anche per chi ti ha mandato il questionario. Non si possono recuperare."
              confirmLabel="Elimina"
              onConfirm={() => remove.mutate()}
            >
              Elimina
            </ConfirmButton>
          </>
        )}
      </PageHeader>
      {editing ? (
        <QuestionnaireForm athleteId={athleteId} item={item} previous={previous} onDone={() => { setEditing(false); window.scrollTo?.(0, 0); }} />
      ) : (
        <Card className="p-4 sm:p-6"><AnswerList questions={item.questions} answers={item.answers} /></Card>
      )}
    </Page>
  );
}
