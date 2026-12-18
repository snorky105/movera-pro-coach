import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { PageHeader } from "@/components/PageHeader";
import { AssignTemplateDialog } from "@/components/plans/AssignTemplateDialog";
import { TemplateEditor } from "@/components/plans/WorkoutPlanEditor";
import { WorkoutPlanView } from "@/components/plans/WorkoutPlanView";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { useSports } from "@/hooks/useSports";
import { useTemplates } from "@/hooks/useTemplates";
import { toast } from "@/hooks/use-toast";
import { groupExercises } from "@/lib/exerciseGroups";
import { deleteTemplate, templatesKey, type WorkoutTemplate } from "@/lib/templates";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Area coach: schede riutilizzabili, private, da assegnare a uno o più atleti. */
export default function Modelli() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { nameOf } = useSports();
  const { data, isPending, error } = useTemplates();
  const [editing, setEditing] = useState<WorkoutTemplate | "new" | null>(null);
  const [assigning, setAssigning] = useState<WorkoutTemplate | null>(null);
  const remove = useMutation({
    mutationFn: deleteTemplate,
    onSuccess: () => toast({ title: "Modello eliminato" }),
    onError: (e) => toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: templatesKey(user?.id) }),
  });

  return (
    <div className="p-6 md:p-10 max-w-5xl mx-auto">
      <PageHeader
        title="Modelli di scheda"
        description="Prepara una scheda una volta sola e assegnala a tutti gli atleti che vuoi."
      >
        <Button className="gap-1.5" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" /> Nuovo modello
        </Button>
      </PageHeader>
      {error ? (
        <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>
      ) : isPending ? (
        <Skeleton className="h-60" />
      ) : data.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          Nessun modello. Creane uno, oppure usa "Salva come modello" sulla scheda di un atleta.
        </p>
      ) : (
        <div className="space-y-4">
          {data.map((t) => (
            <Card key={t.id} role="article" aria-label={t.title} className="p-6 border-border/60">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-xl font-bold flex flex-wrap items-center gap-2.5">
                    {t.title}
                    {t.sport && <Badge variant="secondary">{nameOf(t.sport)}</Badge>}
                  </h2>
                  {t.description && (
                    <p className="text-sm text-muted-foreground mt-1 whitespace-pre-line">{t.description}</p>
                  )}
                  <p className="text-xs text-muted-foreground mt-1">
                    {count(t.blocks.length, "blocco", "blocchi")},{" "}
                    {count(t.blocks.reduce((n, b) => n + groupExercises(b.exercises).length, 0), "esercizio", "esercizi")}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setAssigning(t)}>Assegna</Button>
                  <Button size="sm" variant="outline" onClick={() => setEditing(t)}>Modifica</Button>
                  <ConfirmButton
                    size="sm"
                    variant="ghost"
                    disabled={remove.isPending}
                    title="Eliminare il modello?"
                    description={`"${t.title}" verrà eliminato. Le schede già assegnate restano agli atleti.`}
                    confirmLabel="Elimina"
                    onConfirm={() => remove.mutate(t.id)}
                  >
                    Elimina
                  </ConfirmButton>
                </div>
              </div>
              <details className="mt-4">
                <summary className="text-sm cursor-pointer text-muted-foreground hover:text-foreground">Mostra contenuto</summary>
                <div className="mt-4"><WorkoutPlanView plan={t} volume /></div>
              </details>
            </Card>
          ))}
        </div>
      )}
      {editing && (
        <TemplateEditor template={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />
      )}
      {assigning && <AssignTemplateDialog template={assigning} onClose={() => setAssigning(null)} />}
    </div>
  );
}
