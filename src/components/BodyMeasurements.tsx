import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { MeasurementDialog } from "@/components/MeasurementDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/dates";
import { deleteMeasurement, fetchMeasurements, MEASURES, measurementsKey, type Measurement } from "@/lib/measurements";
import { formatNumber } from "@/lib/numbers";

/**
 * Storico e inserimento delle misure. L'atleta gestisce tutte le proprie; un
 * professionista solo quelle inserite da lui (stessa regola nelle policy RLS).
 */
export function BodyMeasurements({ athleteId, own }: { athleteId: string; own: boolean }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Measurement | "new" | null>(null);
  const { data, isPending, error } = useQuery({
    queryKey: measurementsKey(athleteId),
    queryFn: () => fetchMeasurements(athleteId),
  });
  const remove = useMutation({
    mutationFn: deleteMeasurement,
    onSuccess: () => toast({ title: "Misure eliminate" }),
    onError: (e) => toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: measurementsKey(athleteId) }),
  });

  return (
    <Card className="p-6 border-border/60">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="font-display text-xl font-semibold">Misure corporee</h2>
        <Button variant="outline" className="gap-1.5" data-html2canvas-ignore onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" /> Nuove misure
        </Button>
      </div>
      {error ? (
        <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>
      ) : isPending ? (
        <Skeleton className="h-32" />
      ) : data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{own ? "Nessuna misura inserita." : "Nessuna misura condivisa."}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data</TableHead>
              {MEASURES.map((m) => <TableHead key={m.key} className="text-right">{m.label}</TableHead>)}
              {own && <TableHead>Condivisa</TableHead>}
              <TableHead>Note</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="whitespace-nowrap">{formatDate(r.measured_at)}</TableCell>
                {MEASURES.map((m) => (
                  <TableCell key={m.key} className="text-right tabular-nums">
                    {r[m.key] === null ? "-" : formatNumber(r[m.key], 2)}
                  </TableCell>
                ))}
                {own && <TableCell>{r.shared ? "Sì" : "No"}</TableCell>}
                <TableCell className="text-muted-foreground min-w-32">{r.notes}</TableCell>
                <TableCell>
                  {(own || r.created_by === user?.id) && (
                    <div className="flex justify-end" data-html2canvas-ignore>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={`Modifica misure del ${formatDate(r.measured_at)}`}
                        onClick={() => setEditing(r)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <ConfirmButton
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={`Elimina misure del ${formatDate(r.measured_at)}`}
                        disabled={remove.isPending}
                        title="Eliminare queste misure?"
                        description="Le misure verranno eliminate definitivamente."
                        confirmLabel="Elimina"
                        onConfirm={() => remove.mutate(r.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </ConfirmButton>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {editing && (
        <MeasurementDialog
          athleteId={athleteId}
          own={own}
          measurement={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </Card>
  );
}
