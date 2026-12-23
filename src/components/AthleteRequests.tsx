import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { setAssignmentStatus, type AssignmentStatus, type AssignmentType } from "@/lib/assignments";
import { formatDate } from "@/lib/dates";
import { athleteRequestsKey } from "@/lib/directory";
import { unwrap } from "@/lib/query";
import { LoadError } from "@/components/LoadError";

/** Atleti che hanno scelto il professionista dalla vetrina: accetta o rifiuta. */
export function AthleteRequests({ type, hideEmpty = false }: { type: AssignmentType; hideEmpty?: boolean }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data, isPending, error } = useQuery({
    queryKey: athleteRequestsKey(user?.id, type),
    queryFn: async () =>
      unwrap(
        await supabase
          .from("athlete_assignments")
          .select("id, created_at, athlete:profiles!athlete_assignments_athlete_id_fkey(full_name)")
          .eq("professional_id", user!.id)
          .eq("assignment_type", type)
          .eq("status", "pending")
          .eq("initiated_by", "athlete")
          .order("created_at"),
      ),
    enabled: !!user,
  });
  const answer = useMutation({
    mutationFn: ({ id, status }: { id: string; status: AssignmentStatus }) => setAssignmentStatus(id, status),
    onSuccess: (_d, { status }) =>
      toast({ title: status === "active" ? "Richiesta accettata: l'atleta è collegato" : "Richiesta rifiutata" }),
    onError: (e) => toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" }),
    onSettled: () => {
      for (const queryKey of [athleteRequestsKey(user?.id, type), ["team"], ["linked-athletes"]])
        queryClient.invalidateQueries({ queryKey });
    },
  });

  if (hideEmpty && !error && !data?.length) return null;
  return (
    <section aria-label="Richieste da atleti">
      <h2 className="font-display text-lg font-bold mb-3">
        Richieste da atleti {data && <span className="text-muted-foreground font-normal">({data.length})</span>}
      </h2>
      {error ? (
        <LoadError error={error} />
      ) : isPending ? (
        <Skeleton className="h-20" />
      ) : (
        <Card className="divide-y divide-border/60">
          {data.length === 0 && (
            <p className="px-5 py-6 text-sm text-muted-foreground">
              Nessuna richiesta. Gli atleti possono sceglierti quando il tuo profilo è in vetrina.
            </p>
          )}
          {data.map((r) => {
            const name = r.athlete?.full_name || "Atleta";
            return (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{name}</p>
                  <p className="text-xs text-muted-foreground">Richiesta del {formatDate(r.created_at)}</p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={answer.isPending}
                    aria-label={`Accetta ${name}`}
                    onClick={() => answer.mutate({ id: r.id, status: "active" })}
                  >
                    Accetta
                  </Button>
                  <ConfirmButton
                    size="sm"
                    variant="outline"
                    disabled={answer.isPending}
                    aria-label={`Rifiuta ${name}`}
                    title={`Rifiutare la richiesta di ${name}?`}
                    description="Finché il tuo profilo è in vetrina, l'atleta potrà inviarti una nuova richiesta."
                    confirmLabel="Rifiuta"
                    onConfirm={() => answer.mutate({ id: r.id, status: "ended" })}
                  >
                    Rifiuta
                  </ConfirmButton>
                </div>
              </div>
            );
          })}
        </Card>
      )}
    </section>
  );
}
