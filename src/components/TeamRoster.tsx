import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { AthleteRequests } from "@/components/AthleteRequests";
import { ConfirmButton } from "@/components/ConfirmButton";
import { InviteAthleteDialog } from "@/components/InviteAthleteDialog";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { setAssignmentStatus, type AssignmentType } from "@/lib/assignments";
import { fetchAthletesWithoutConsent } from "@/lib/consent";
import { formatDate } from "@/lib/dates";
import { distinguish } from "@/lib/homonyms";
import { unwrap } from "@/lib/query";

async function fetchTeam(professionalId: string, type: AssignmentType) {
  const [assignments, invitations, blocked] = await Promise.all([
    supabase
      .from("athlete_assignments")
      .select(
        "id, status, created_at, initiated_by, invited_email, athlete_id, athlete:profiles!athlete_assignments_athlete_id_fkey(full_name)",
      )
      .eq("professional_id", professionalId)
      .eq("assignment_type", type)
      .order("created_at", { ascending: false }),
    supabase
      .from("assignment_invitations")
      .select("id, email, expires_at")
      .eq("professional_id", professionalId)
      .eq("assignment_type", type)
      .order("created_at", { ascending: false }),
    fetchAthletesWithoutConsent(),
  ]);
  return { assignments: unwrap(assignments), invitations: unwrap(invitations), blocked };
}

/** Atleti collegati al professionista, divisi per stato. */
export function TeamRoster({ type, basePath }: { type: AssignmentType; basePath: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["team", user?.id, type];
  const { data, isPending, error } = useQuery({
    queryKey,
    queryFn: () => fetchTeam(user!.id, type),
    enabled: !!user,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey });

  const onError = (e: Error) =>
    toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" });
  const cancelPending = useMutation({
    mutationFn: (id: string) => setAssignmentStatus(id, "ended"),
    onSuccess: () => toast({ title: "Invito annullato" }),
    onError,
    onSettled: refresh,
  });
  const cancelInvitation = useMutation({
    mutationFn: async (id: string) =>
      unwrap(await supabase.from("assignment_invitations").delete().eq("id", id)),
    onSuccess: () => toast({ title: "Invito annullato" }),
    onError,
    onSettled: refresh,
  });

  if (error) return <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>;
  if (isPending) return <Skeleton className="h-60" />;

  const byStatus = (...s: string[]) => data.assignments.filter((a) => s.includes(a.status));
  const active = byStatus("active");
  // Le richieste arrivate dagli atleti stanno in AthleteRequests.
  const pending = byStatus("pending").filter((a) => a.initiated_by === "professional");
  const closed = byStatus("paused", "ended");
  const names = new Map(
    distinguish(
      active.map((a) => ({
        id: a.athlete_id,
        name: a.athlete?.full_name || a.invited_email || "Atleta",
        email: a.invited_email,
        since: a.created_at,
      })),
    ).map((a) => [a.id, a.name]),
  );

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <InviteAthleteDialog type={type} onInvited={refresh} />
      </div>

      <AthleteRequests type={type} />

      <Section title="Attivi" count={active.length} empty="Nessun atleta collegato. Invitane uno per iniziare.">
        {active.map((a) => (
          <Link
            key={a.id}
            to={`${basePath}/atleti/${a.athlete_id}`}
            className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-muted/30 transition-base"
          >
            <span className="text-sm font-medium">{names.get(a.athlete_id)}</span>
            <span className="flex items-center gap-3">
              {data.blocked.includes(a.athlete_id) && <Badge variant="outline">Manca il consenso</Badge>}
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </span>
          </Link>
        ))}
      </Section>

      <Section title="In attesa di accettazione" count={pending.length} empty="Nessuna richiesta in attesa.">
        {pending.map((a) => (
          <Row key={a.id} title={a.invited_email ?? "Atleta registrato"} detail={`Invitato il ${formatDate(a.created_at)}`}>
            <ConfirmButton
              variant="outline"
              size="sm"
              disabled={cancelPending.isPending}
              title="Annullare l'invito?"
              description="Il collegamento verrà chiuso: per riaprirlo servirà un amministratore."
              confirmLabel="Annulla invito"
              onConfirm={() => cancelPending.mutate(a.id)}
            >
              Annulla invito
            </ConfirmButton>
          </Row>
        ))}
      </Section>

      <Section title="Inviti email inviati" count={data.invitations.length} empty="Nessun invito a persone non registrate.">
        {data.invitations.map((i) => {
          const expired = new Date(i.expires_at) < new Date();
          return (
            <Row
              key={i.id}
              title={i.email}
              detail={expired ? "Scaduto: invita di nuovo per rinnovarlo" : `Valido fino al ${formatDate(i.expires_at)}`}
            >
              <ConfirmButton
                variant="outline"
                size="sm"
                disabled={cancelInvitation.isPending}
                title="Annullare l'invito?"
                description={`${i.email} non troverà più la tua richiesta quando si registrerà.`}
                confirmLabel="Annulla invito"
                onConfirm={() => cancelInvitation.mutate(i.id)}
              >
                Annulla invito
              </ConfirmButton>
            </Row>
          );
        })}
      </Section>

      {closed.length > 0 && (
        <Section title="In pausa o chiusi" count={closed.length}>
          {closed.map((a) => (
            <Row
              key={a.id}
              title={a.invited_email ?? "Atleta"}
              detail={
                a.status === "paused"
                  ? "Condivisione in pausa: può riattivarla solo l'atleta"
                  : "Rifiutato o chiuso: può riaprirlo un amministratore, o l'atleta con una richiesta dalla vetrina"
              }
            >
              <Badge variant="outline">{a.status === "paused" ? "In pausa" : "Chiuso"}</Badge>
            </Row>
          ))}
        </Section>
      )}
    </div>
  );
}

function Section({ title, count, empty, children }: {
  title: string;
  count: number;
  empty?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title}>
      <h2 className="font-display text-lg font-bold mb-3">
        {title} <span className="text-muted-foreground font-normal">({count})</span>
      </h2>
      <Card className="border-border/60 divide-y divide-border/60 overflow-hidden">
        {count ? children : <p className="px-5 py-6 text-sm text-muted-foreground">{empty}</p>}
      </Card>
    </section>
  );
}

function Row({ title, detail, children }: { title: string; detail: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div className="min-w-0">
        <p className="text-sm font-medium truncate">{title}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </div>
      {children}
    </div>
  );
}
