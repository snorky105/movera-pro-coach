import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { MetricsPanel } from "@/components/MetricsPanel";
import { RosterPage } from "@/components/RosterPage";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { LinkedAthlete } from "@/hooks/useLinkedAthletes";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { useToday } from "@/hooks/useToday";
import { addDays, formatDate } from "@/lib/dates";
import { pdfBrand } from "@/lib/brand";
import { exportElementPdf } from "@/lib/exportPdf";
import { formatNumber } from "@/lib/numbers";
import { fetchRosterCheckIns } from "@/lib/roster";
import { weeklyChange } from "@/lib/weight";
import { LoadError } from "@/components/LoadError";

/** Progressi degli atleti collegati, dai dati che hanno scelto di condividere. */
export default function Progressi() {
  return (
    <RosterPage
      title="Progressi e misure"
      description="Peso, check-in, misure e foto condivisi dai tuoi atleti."
      overview={(athletes, select) => <Overview athletes={athletes} onSelect={select} />}
      detail={(a) => <AthleteProgressDetail athlete={a} />}
    />
  );
}

function Overview({ athletes, onSelect }: { athletes: LinkedAthlete[]; onSelect: (id: string) => void }) {
  const today = useToday();
  const ids = athletes.map((a) => a.id);
  const { data, isPending, error } = useQuery({
    queryKey: ["roster-progress", today, ids],
    queryFn: () => fetchRosterCheckIns(ids, addDays(today, -29), today),
  });
  if (error) return <LoadError error={error} />;
  if (isPending) return <Skeleton className="h-60" />;

  return (
    <Card className="p-1 sm:p-2">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Atleta</TableHead>
            <TableHead className="text-right"><span className="sm:hidden">Peso</span><span className="hidden sm:inline">Ultimo peso</span></TableHead>
            <TableHead className="text-right"><span className="sm:hidden">7 giorni</span><span className="hidden sm:inline">Variazione settimanale</span></TableHead>
            <TableHead className="hidden text-right md:table-cell">Check-in in 30 giorni</TableHead>
            <TableHead className="hidden sm:table-cell">Ultimo check-in</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {athletes.map((a) => {
            const own = data.filter((c) => c.athlete_id === a.id);
            const weight = own.find((c) => c.weight_kg !== null)?.weight_kg;
            const change = weeklyChange(own, today);
            return (
              <TableRow key={a.id}>
                <TableCell className="font-medium">{a.name}</TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">{weight ? `${formatNumber(weight)} kg` : "-"}</TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {change === null ? "-" : `${change > 0 ? "+" : ""}${formatNumber(change, 2)} kg`}
                </TableCell>
                <TableCell className="hidden text-right tabular-nums md:table-cell">{own.length}</TableCell>
                <TableCell className="hidden sm:table-cell">{own[0] ? formatDate(own[0].checkin_date) : "-"}</TableCell>
                <TableCell className="text-right">
                  <Button size="sm" variant="outline" aria-label={`Apri: ${a.name}`} onClick={() => onSelect(a.id)}>
                    Apri
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}

function AthleteProgressDetail({ athlete }: { athlete: LinkedAthlete }) {
  const { user } = useAuth();
  const report = useRef<HTMLDivElement>(null);
  const today = useToday();
  const [exporting, setExporting] = useState(false);

  const exportPdf = async () => {
    if (!report.current) return;
    setExporting(true);
    try {
      await exportElementPdf(report.current, `progressi-${today}.pdf`, {
        title: athlete.name, subtitle: `Progressi al ${formatDate(today)}`, brand: await pdfBrand(user?.id),
      });
      toast({ title: "PDF esportato" });
    } catch (e) {
      console.error(e);
      toast({ title: "Esportazione non riuscita", variant: "destructive" });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="outline" className="gap-2" onClick={exportPdf} disabled={exporting}>
          <Download className="h-4 w-4" /> {exporting ? "Esporto..." : "Esporta PDF"}
        </Button>
      </div>
      <div ref={report}>
        <h2 className="font-display text-2xl font-bold mb-4">{athlete.name}</h2>
        <MetricsPanel athleteId={athlete.id} />
      </div>
    </div>
  );
}
