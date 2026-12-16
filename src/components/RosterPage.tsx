import { Link } from "react-router-dom";
import { AthletePicker, useSelectedAthlete } from "@/components/AthletePicker";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useLinkedAthletes, type LinkedAthlete } from "@/hooks/useLinkedAthletes";
import { ROLE_HOME } from "@/lib/roles";

type Props = {
  eyebrow: string;
  title: string;
  description: string;
  actions?: React.ReactNode;
  overview: (athletes: LinkedAthlete[], select: (id: string) => void) => React.ReactNode;
  detail: (athlete: LinkedAthlete) => React.ReactNode;
};

/** Pagina di un professionista: riepilogo di tutti gli atleti collegati o dettaglio di uno. */
export function RosterPage({ eyebrow, title, description, actions, overview, detail }: Props) {
  const { data, isPending, error, type } = useLinkedAthletes();
  const athletes = data?.athletes ?? [];
  const [selected, select] = useSelectedAthlete(athletes);

  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader eyebrow={eyebrow} title={title} description={description}>{actions}</PageHeader>
      {error ? (
        <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>
      ) : isPending ? (
        <Skeleton className="h-60" />
      ) : athletes.length === 0 ? (
        <Card className="p-10 text-center border-border/60">
          <p className="text-muted-foreground mb-4">Non hai ancora atleti collegati.</p>
          <Button asChild>
            <Link to={`${ROLE_HOME[type === "coaching" ? "coach" : "nutrizionista"]}/atleti`}>Invita un atleta</Link>
          </Button>
        </Card>
      ) : (
        <div className="space-y-6">
          <AthletePicker athletes={athletes} selected={selected} onSelect={select} />
          {selected ? <div key={selected.id}>{detail(selected)}</div> : overview(athletes, select)}
        </div>
      )}
    </div>
  );
}
