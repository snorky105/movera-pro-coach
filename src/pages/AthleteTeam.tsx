import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ConfirmButton } from "@/components/ConfirmButton";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { setAssignmentStatus, type AssignmentStatus, type AssignmentType } from "@/lib/assignments";
import { formatDate } from "@/lib/dates";
import { unwrap } from "@/lib/query";

const ROLE_OF: Record<AssignmentType, string> = { coaching: "Coach", nutrition: "Nutrizionista" };

const DONE: Partial<Record<AssignmentStatus, string>> = {
  active: "Condivisione attiva",
  paused: "Condivisione in pausa",
  ended: "Collegamento chiuso",
};

export const athleteTeamKey = (athleteId?: string) => ["my-team", athleteId];

export async function fetchAthleteTeam(athleteId: string) {
  return unwrap(
    await supabase
      .from("athlete_assignments")
      .select(
        "id, status, assignment_type, created_at, initiated_by, professional_id, professional:profiles!athlete_assignments_professional_id_fkey(full_name)",
      )
      .eq("athlete_id", athleteId)
      .neq("status", "ended")
      .order("created_at"),
  );
}

export default function AthleteTeam() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data, isPending, error } = useQuery({
    queryKey: athleteTeamKey(user?.id),
    queryFn: () => fetchAthleteTeam(user!.id),
    enabled: !!user,
  });
  const change = useMutation({
    mutationFn: ({ id, status }: { id: string; status: AssignmentStatus }) => setAssignmentStatus(id, status),
    onSuccess: (_d, { status }) => toast({ title: DONE[status] }),
    onError: (e) => toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: athleteTeamKey(user?.id) }),
  });

  const invites = data?.filter((a) => a.status === "pending" && a.initiated_by === "professional") ?? [];
  const requests = data?.filter((a) => a.status === "pending" && a.initiated_by === "athlete") ?? [];
  const team = data?.filter((a) => a.status !== "pending") ?? [];

  return (
    <div className="p-6 md:p-10 max-w-4xl mx-auto">
      <PageHeader
        eyebrow="Condivisione"
        title="Il mio Team & Inviti"
        description="Decidi chi può vedere i tuoi dati. Puoi sospendere la condivisione in qualsiasi momento."
      >
        <Button asChild><Link to="/app/atleta/esplora">Trova un professionista</Link></Button>
      </PageHeader>

      <Card className="p-5 mb-8 border-border/60 text-sm text-muted-foreground">
        Un professionista attivo vede i check-in e le misure che hai lasciato condivisi, le foto progressi, le
        serie registrate, il diario alimentare, le schede e i piani. Il diario personale resta solo tuo.
      </Card>

      {error && <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>}
      {isPending && <Skeleton className="h-48" />}

      {data && (
        <div className="space-y-8">
          <section aria-label="Inviti ricevuti">
            <h2 className="font-display text-xl font-semibold mb-3">Inviti ricevuti ({invites.length})</h2>
            <Card className="border-border/60 divide-y divide-border/60">
              {invites.length === 0 && <p className="px-5 py-6 text-sm text-muted-foreground">Nessun invito in attesa.</p>}
              {invites.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div>
                    <p className="text-sm font-medium">{a.professional?.full_name || "Professionista"}</p>
                    <p className="text-xs text-muted-foreground">
                      {ROLE_OF[a.assignment_type]}, invito del {formatDate(a.created_at)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" disabled={change.isPending} onClick={() => change.mutate({ id: a.id, status: "active" })}>
                      Accetta
                    </Button>
                    <ConfirmButton
                      size="sm"
                      variant="outline"
                      disabled={change.isPending}
                      title="Rifiutare l'invito?"
                      description="Non potrà invitarti di nuovo. Se cambi idea potrai scegliere tu il professionista dalla vetrina, se è presente, o rivolgerti a un amministratore."
                      confirmLabel="Rifiuta"
                      onConfirm={() => change.mutate({ id: a.id, status: "ended" })}
                    >
                      Rifiuta
                    </ConfirmButton>
                  </div>
                </div>
              ))}
            </Card>
          </section>

          {requests.length > 0 && (
            <section aria-label="Richieste inviate">
              <h2 className="font-display text-xl font-semibold mb-3">Richieste inviate ({requests.length})</h2>
              <Card className="border-border/60 divide-y divide-border/60">
                {requests.map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <div>
                      <p className="text-sm font-medium">{a.professional?.full_name || "Professionista"}</p>
                      <p className="text-xs text-muted-foreground">
                        {ROLE_OF[a.assignment_type]}, richiesta del {formatDate(a.created_at)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={change.isPending}
                      onClick={() => change.mutate({ id: a.id, status: "ended" })}
                    >
                      Annulla richiesta
                    </Button>
                  </div>
                ))}
              </Card>
            </section>
          )}

          <section aria-label="Il mio team">
            <h2 className="font-display text-xl font-semibold mb-3">Il mio team ({team.length})</h2>
            <Card className="border-border/60 divide-y divide-border/60">
              {team.length === 0 && <p className="px-5 py-6 text-sm text-muted-foreground">Nessun professionista collegato.</p>}
              {team.map((a) => {
                const active = a.status === "active";
                return (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <div>
                      <div className="text-sm font-medium flex items-center gap-2">
                        {a.professional?.full_name || "Professionista"}
                        <Badge variant="outline">{active ? "Vede i tuoi dati" : "In pausa"}</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{ROLE_OF[a.assignment_type]}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={change.isPending}
                        onClick={() => change.mutate({ id: a.id, status: active ? "paused" : "active" })}
                      >
                        {active ? "Sospendi condivisione" : "Riattiva"}
                      </Button>
                      <ConfirmButton
                        size="sm"
                        variant="ghost"
                        disabled={change.isPending}
                        title="Chiudere il collegamento?"
                        description="Il professionista perde subito l'accesso ai tuoi dati. Per ricollegarvi dovrai inviargli una richiesta dalla vetrina, se è presente, o rivolgerti a un amministratore."
                        confirmLabel="Chiudi collegamento"
                        onConfirm={() => change.mutate({ id: a.id, status: "ended" })}
                      >
                        Chiudi
                      </ConfirmButton>
                    </div>
                  </div>
                );
              })}
            </Card>
          </section>
        </div>
      )}
    </div>
  );
}
