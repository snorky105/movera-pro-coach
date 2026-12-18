import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Apple, ClipboardCheck, Download, Dumbbell, MailQuestion, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { Upcoming } from "@/components/agenda/Upcoming";
import { CoachExportDialog } from "@/components/CoachExportDialog";
import { GettingStarted } from "@/components/GettingStarted";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useLinkedAthletes } from "@/hooks/useLinkedAthletes";
import { useToday } from "@/hooks/useToday";
import { buildAlerts } from "@/lib/alerts";
import { addDays, formatDate } from "@/lib/dates";
import { formatNumber } from "@/lib/numbers";
import { fetchRosterCheckIns, fetchRosterPlans, type RosterCheckIn } from "@/lib/roster";
import { ROLE_HOME } from "@/lib/roles";

const RECENT = 8;

const summary = (c: RosterCheckIn) =>
  [
    c.weight_kg !== null && `${formatNumber(c.weight_kg)} kg`,
    c.sleep_hours !== null && `sonno ${formatNumber(c.sleep_hours)} h`,
    c.energy_level !== null && `energia ${c.energy_level}/10`,
    c.soreness_level !== null && `DOMS ${c.soreness_level}/10`,
  ]
    .filter(Boolean)
    .join(", ");

export function ProfessionalDashboard({ greetingName }: { greetingName: string }) {
  const today = useToday();
  const [exportOpen, setExportOpen] = useState(false);
  const linked = useLinkedAthletes();
  const isCoach = linked.type === "coaching";
  const base = ROLE_HOME[isCoach ? "coach" : "nutrizionista"];
  const table = isCoach ? "workout_plans" : "nutrition_plans";
  const athletes = linked.data?.athletes ?? [];
  const ids = athletes.map((a) => a.id);

  const details = useQuery({
    queryKey: ["dashboard", table, today, ids],
    queryFn: async () => {
      const [checkIns, plans] = await Promise.all([
        fetchRosterCheckIns(ids, addDays(today, -13), today),
        fetchRosterPlans(table, ids),
      ]);
      return { checkIns, plans };
    },
    enabled: ids.length > 0,
  });

  const error = linked.error ?? details.error;
  const loading = linked.isPending || (ids.length > 0 && details.isPending);
  const { checkIns = [], plans = [] } = details.data ?? {};
  const alerts = buildAlerts(athletes, checkIns, plans, today, isCoach ? "programma di allenamento" : "piano alimentare");
  const nameOf = (id: string) => athletes.find((a) => a.id === id)?.name ?? "Atleta";

  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader
        greeting={`Ciao, ${greetingName}`}
        title={isCoach ? "Dashboard Coach" : "Dashboard Nutrizionista"}
        description="I tuoi atleti collegati, i loro ultimi check-in e cosa richiede attenzione."
      >
        <Button variant="outline" className="gap-2" disabled={!athletes.length} onClick={() => setExportOpen(true)}>
          <Download className="h-4 w-4" /> Esporta report
        </Button>
        <Button asChild><Link to={`${base}/atleti`}>I tuoi atleti</Link></Button>
      </PageHeader>
      <GettingStarted role={isCoach ? "coach" : "nutrizionista"} />
      <Upcoming />

      {error ? (
        <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>
      ) : loading ? (
        <Skeleton className="h-96" />
      ) : (
        <>
          {linked.data.requests > 0 && (
            <Card className="p-4 mb-6 flex flex-wrap items-center gap-3 border-primary/40 bg-primary-soft">
              <Users className="h-5 w-5 text-primary" />
              <p className="text-sm flex-1">
                {linked.data.requests === 1
                  ? "Un atleta ti ha chiesto di seguirlo."
                  : `${linked.data.requests} atleti ti hanno chiesto di seguirli.`}
              </p>
              <Button size="sm" asChild><Link to={`${base}/vetrina`}>Rispondi</Link></Button>
            </Card>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <StatCard label="Atleti attivi" value={String(athletes.length)} icon={Users} />
            <StatCard
              label="Check-in di oggi"
              value={String(checkIns.filter((c) => c.checkin_date === today).length)}
              icon={ClipboardCheck}
              accent="success"
            />
            <StatCard
              label={isCoach ? "Schede attive" : "Piani attivi"}
              value={String(plans.filter((p) => p.status === "active").length)}
              icon={isCoach ? Dumbbell : Apple}
            />
            <StatCard label="Inviti in attesa" value={String(linked.data.pending)} icon={MailQuestion} accent="accent" />
          </div>

          {athletes.length === 0 ? (
            <Card className="p-10 text-center border-border/60">
              <p className="text-muted-foreground mb-4">Non hai ancora atleti collegati.</p>
              <Button asChild><Link to={`${base}/atleti`}>Invita il primo atleta</Link></Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              <ListCard title={`Da controllare (${alerts.length})`} empty="Nessuna segnalazione: tutto in ordine.">
                {alerts.map((a) => (
                  <ItemLink key={`${a.athleteId}-${a.message}`} to={`${base}/atleti/${a.athleteId}`} title={a.name} detail={a.message} />
                ))}
              </ListCard>
              <ListCard title="Check-in recenti" empty="Nessun check-in condiviso negli ultimi 14 giorni.">
                {checkIns.slice(0, RECENT).map((c) => (
                  <ItemLink
                    key={`${c.athlete_id}-${c.checkin_date}`}
                    to={`${base}/atleti/${c.athlete_id}`}
                    title={nameOf(c.athlete_id)}
                    detail={summary(c) || "Check-in senza valori principali"}
                    aside={c.checkin_date === today ? "Oggi" : formatDate(c.checkin_date, "d MMM")}
                  />
                ))}
              </ListCard>
            </div>
          )}
        </>
      )}
      {isCoach && <CoachExportDialog open={exportOpen} onOpenChange={setExportOpen} />}
    </div>
  );
}

function ListCard({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <section aria-label={title}>
      <h2 className="font-display text-xl font-bold mb-3">{title}</h2>
      <Card className="border-border/60 divide-y divide-border/60 overflow-hidden max-h-[560px] overflow-y-auto">
        {children.length ? children : <p className="px-5 py-6 text-sm text-muted-foreground">{empty}</p>}
      </Card>
    </section>
  );
}

function ItemLink({ to, title, detail, aside }: { to: string; title: string; detail: string; aside?: string }) {
  return (
    <Link to={to} className="flex items-start justify-between gap-4 px-5 py-3.5 hover:bg-muted/30 transition-base">
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-sm text-muted-foreground">{detail}</span>
      </span>
      {aside && <span className="text-xs text-muted-foreground whitespace-nowrap pt-0.5">{aside}</span>}
    </Link>
  );
}
