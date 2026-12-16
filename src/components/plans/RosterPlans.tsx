import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { LinkedAthlete } from "@/hooks/useLinkedAthletes";
import { formatDate } from "@/lib/dates";
import { STATUS_LABELS, type PlanTable } from "@/lib/plans";
import { fetchRosterPlans } from "@/lib/roster";

type Props = {
  table: PlanTable;
  athletes: LinkedAthlete[];
  editable: boolean;
  onSelect: (athleteId: string) => void;
};

/** Piani di tutti gli atleti collegati, compresi gli atleti che non ne hanno. */
export function RosterPlans({ table, athletes, editable, onSelect }: Props) {
  const ids = athletes.map((a) => a.id);
  const { data, isPending, error } = useQuery({
    queryKey: [table, "roster", ids],
    queryFn: () => fetchRosterPlans(table, ids),
  });
  if (error) return <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>;
  if (isPending) return <Skeleton className="h-60" />;

  // Dei piani creati dall'atleta interessa solo quello che sta seguendo.
  const visible = data.filter((p) => p.status === "active" || (editable && p.owner === "professional"));
  const rows = athletes.flatMap((athlete) => {
    const own = visible.filter((p) => p.athlete_id === athlete.id);
    return own.length ? own.map((plan) => ({ athlete, plan })) : [{ athlete, plan: null }];
  });

  return (
    <Card className="border-border/60 p-2">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Atleta</TableHead>
            <TableHead>Titolo</TableHead>
            <TableHead>Stato</TableHead>
            <TableHead>Inizio</TableHead>
            <TableHead>Fine</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ athlete, plan }) => (
            <TableRow key={plan?.id ?? athlete.id}>
              <TableCell className="font-medium">{athlete.name}</TableCell>
              <TableCell className={plan ? "" : "text-muted-foreground"}>
                {plan?.title ?? (editable ? "Nessun piano" : "Nessun piano attivo")}
                {plan?.owner === "athlete" && <span className="text-muted-foreground"> (creato dall'atleta)</span>}
              </TableCell>
              <TableCell>
                {plan && (
                  <Badge variant={plan.status === "active" ? "default" : "outline"}>{STATUS_LABELS[plan.status]}</Badge>
                )}
              </TableCell>
              <TableCell>{plan?.start_date ? formatDate(plan.start_date) : "-"}</TableCell>
              <TableCell>{plan?.end_date ? formatDate(plan.end_date) : "-"}</TableCell>
              <TableCell className="text-right">
                {(plan || editable) && (
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={`${plan ? "Apri" : "Crea"}: ${athlete.name}${plan ? `, ${plan.title}` : ""}`}
                    onClick={() => onSelect(athlete.id)}
                  >
                    {plan ? "Apri" : "Crea"}
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}
