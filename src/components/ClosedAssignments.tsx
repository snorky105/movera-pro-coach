import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { ASSIGNMENT_LABELS, setAssignmentStatus } from "@/lib/assignments";
import { formatDate } from "@/lib/dates";
import { fetchAll } from "@/lib/query";

const queryKey = ["closed-assignments"];

/** Collegamenti rifiutati, annullati o chiusi. Solo l'admin può riportarli in attesa. */
export function ClosedAssignments() {
  const queryClient = useQueryClient();
  const { data, isPending, error } = useQuery({
    queryKey,
    queryFn: () =>
      fetchAll((from, to) =>
        supabase
          .from("athlete_assignments")
          .select(
            "id, assignment_type, ended_at, invited_email, athlete:profiles!athlete_assignments_athlete_id_fkey(full_name), professional:profiles!athlete_assignments_professional_id_fkey(full_name)",
          )
          .eq("status", "ended")
          .order("updated_at", { ascending: false })
          .order("id")
          .range(from, to),
      ),
  });
  const reopen = useMutation({
    mutationFn: (id: string) => setAssignmentStatus(id, "pending"),
    onSuccess: () => toast({ title: "Invito riaperto", description: "L'atleta deve accettarlo di nuovo." }),
    onError: (e) => toast({ title: "Invito non riaperto", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Inviti rifiutati, annullati o chiusi{data && ` (${data.length})`}</CardTitle>
        <p className="text-sm text-muted-foreground">
          Riaprendo un invito il professionista non vede alcun dato finché l'atleta non accetta.
        </p>
      </CardHeader>
      <CardContent>
        {error ? (
          <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>
        ) : isPending ? (
          <Skeleton className="h-40" />
        ) : data.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nessun invito chiuso.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Atleta</TableHead>
                <TableHead>Professionista</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Chiuso il</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-medium">{a.athlete?.full_name || a.invited_email || "Atleta"}</TableCell>
                  <TableCell>{a.professional?.full_name || "Professionista"}</TableCell>
                  <TableCell>{ASSIGNMENT_LABELS[a.assignment_type]}</TableCell>
                  <TableCell>{a.ended_at ? formatDate(a.ended_at) : "n/d"}</TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="outline" disabled={reopen.isPending} onClick={() => reopen.mutate(a.id)}>
                      Riapri invito
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
