import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LoadError } from "@/components/LoadError";
import { AnswerList } from "@/components/questionnaires/AnswerList";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { useQuestionnaireTemplates } from "@/hooks/useQuestionnaireTemplates";
import { toast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/dates";
import { DEFAULTS, deleteQuestionnaire, fetchQuestionnaires, questionnairesKey, sendQuestionnaire } from "@/lib/questionnaires";

/** Nella scheda dell'atleta: i questionari che gli ha mandato chi guarda, con le risposte. */
export function QuestionnairePanel({ athleteId, home }: { athleteId: string; home: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { type, ...templates } = useQuestionnaireTemplates();
  const key = questionnairesKey(athleteId);
  const list = useQuery({
    queryKey: [...key, user?.id, type],
    queryFn: () => fetchQuestionnaires(athleteId, { by: user!.id, type }),
    enabled: !!user,
  });
  const [picked, setPicked] = useState("");
  const send = useMutation({
    mutationFn: () => sendQuestionnaire(athleteId, type, templates.data?.find((t) => t.id === picked) ?? DEFAULTS[type]),
    onSuccess: () => toast({ title: "Questionario inviato", description: "L'atleta ha ricevuto una notifica." }),
    onError: (e) => toast({ title: "Questionario non inviato", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
  const withdraw = useMutation({
    mutationFn: deleteQuestionnaire,
    onSuccess: () => toast({ title: "Questionario ritirato" }),
    onError: (e) => toast({ title: "Questionario non ritirato", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
  const error = list.error ?? templates.error;
  if (error) return <LoadError error={error} />;
  if (!list.data || !templates.data) return <Skeleton className="h-60" />;

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-end gap-3 p-4 sm:p-6">
        <label className="min-w-0 flex-1 basis-60 space-y-1.5">
          <span className="text-xs font-medium">Questionario da inviare</span>
          <select className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base md:text-sm" value={picked} onChange={(e) => setPicked(e.target.value)}>
            <option value="">{DEFAULTS[type].title} (pronta all'uso)</option>
            {templates.data.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </label>
        <Button disabled={send.isPending} onClick={() => send.mutate()}>{send.isPending ? "Invio..." : "Invia questionario"}</Button>
        <Button variant="ghost" asChild><Link to={`${home}/questionari`}>Scrivi le tue domande</Link></Button>
      </Card>
      {!list.data.length && (
        <p className="mx-auto max-w-md py-8 text-center text-sm text-muted-foreground">
          Non hai ancora mandato questionari a questo atleta. Le risposte arriveranno qui.
        </p>
      )}
      {list.data.map((item, i) => (
        <Card key={item.id} role="article" aria-label={item.title} className="p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="break-words font-display text-xl font-bold">{item.title}</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {item.submitted_at ? `Compilato il ${formatDate(item.submitted_at)}` : `In attesa, inviato il ${formatDate(item.created_at)}`}
              </p>
            </div>
            {!item.submitted_at && (
              <ConfirmButton
                size="sm"
                variant="ghost"
                disabled={withdraw.isPending}
                title="Ritirare il questionario?"
                description={`"${item.title}" sparisce dall'area dell'atleta. Potrai mandarlo di nuovo.`}
                confirmLabel="Ritira"
                onConfirm={() => withdraw.mutate(item.id)}
              >
                Ritira
              </ConfirmButton>
            )}
          </div>
          {item.submitted_at && (
            <details className="mt-4" open={i === list.data.findIndex((x) => x.submitted_at)}>
              <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">Risposte</summary>
              <div className="mt-4"><AnswerList questions={item.questions} answers={item.answers} /></div>
            </details>
          )}
        </Card>
      ))}
    </div>
  );
}
