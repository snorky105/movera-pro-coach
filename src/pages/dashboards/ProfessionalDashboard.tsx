import { useState } from "react";
import { ChevronRight, Download, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { Upcoming } from "@/components/agenda/Upcoming";
import { AlertChips } from "@/components/AlertChips";
import { CoachExportDialog } from "@/components/CoachExportDialog";
import { GettingStarted } from "@/components/GettingStarted";
import { Initials } from "@/components/Initials";
import { LoadError } from "@/components/LoadError";
import { Page } from "@/components/Page";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useLinkedAthletes } from "@/hooks/useLinkedAthletes";
import { useRosterStatus } from "@/hooks/useRosterStatus";
import { dayTitle, formatDate } from "@/lib/dates";
import { formatNumber } from "@/lib/numbers";
import type { RosterCheckIn } from "@/lib/roster";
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
  const [exportOpen, setExportOpen] = useState(false);
  const linked = useLinkedAthletes();
  const isCoach = linked.type === "coaching";
  const base = ROLE_HOME[isCoach ? "coach" : "nutrizionista"];
  const athletes = linked.data?.athletes ?? [];
  const { today, checkIns, plans, alerts, ...status } = useRosterStatus(athletes, linked.type);
  const error = linked.error ?? status.error;
  const nameOf = (id: string) => athletes.find((a) => a.id === id)?.name ?? "Atleta";
  const toCheck = athletes
    .map((a) => ({ ...a, alerts: alerts.filter((x) => x.athleteId === a.id) }))
    .filter((a) => a.alerts.length > 0)
    // Prima chi sta male, poi chi ha più cose in sospeso.
    .sort((a, b) =>
      Number(b.alerts.some((x) => x.kind === "body")) - Number(a.alerts.some((x) => x.kind === "body")) ||
      b.alerts.length - a.alerts.length);

  return (
    <Page>
      <PageHeader title={`Ciao, ${greetingName.split(" ")[0]}`} description={dayTitle(today)}>
        <Button variant="outline" disabled={!athletes.length} onClick={() => setExportOpen(true)}>
          <Download /> Esporta report
        </Button>
      </PageHeader>
      <GettingStarted role={isCoach ? "coach" : "nutrizionista"} />

      {error ? (
        <LoadError error={error} />
      ) : linked.isPending || status.isPending ? (
        <div className="space-y-6">
          <Skeleton className="h-20" />
          <Skeleton className="h-80" />
        </div>
      ) : (
        <>
          {linked.data.requests > 0 && (
            <Card className="mb-6 flex flex-wrap items-center gap-3 border-primary/40 bg-primary-soft p-4">
              <Users aria-hidden className="h-5 w-5 text-primary" />
              <p className="flex-1 basis-48 text-sm">
                {linked.data.requests === 1
                  ? "Un atleta ti ha chiesto di seguirlo."
                  : `${linked.data.requests} atleti ti hanno chiesto di seguirli.`}
              </p>
              <Button size="sm" asChild><Link to={`${base}/vetrina`}>Rispondi</Link></Button>
            </Card>
          )}
          {athletes.length === 0 ? (
            <>
              <Upcoming />
              <Card className="p-10 text-center">
                <p className="mb-4 text-muted-foreground">Non hai ancora atleti collegati.</p>
                <Button asChild><Link to={`${base}/atleti`}>Invita il primo atleta</Link></Button>
              </Card>
            </>
          ) : (
            <>
              <dl className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60 sm:grid-cols-4">
                <Figure to={`${base}/atleti`} label="Atleti attivi" value={athletes.length} />
                <Figure to={`${base}/progressi`} label="Check-in di oggi" value={checkIns.filter((c) => c.checkin_date === today).length} of={athletes.length} />
                <Figure
                  to={`${base}/${isCoach ? "schede" : "piani"}`}
                  label={isCoach ? "Schede attive" : "Piani attivi"}
                  value={plans.filter((p) => p.status === "active").length}
                />
                <Figure to={`${base}/atleti`} label="Inviti in attesa" value={linked.data.pending} />
              </dl>

              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
                <ListCard label={`Da controllare (${alerts.length})`} title="Da controllare" count={toCheck.length} empty="Nessuna segnalazione: tutto in ordine.">
                  {toCheck.map((a) => (
                    <Link key={a.id} to={`${base}/atleti/${a.id}`} className="flex items-center gap-3 px-4 py-3 transition-base hover:bg-muted/40 sm:px-5">
                      <Initials name={a.name} />
                      <span className="min-w-0 flex-1 space-y-1.5">
                        <span className="block text-sm font-semibold">{a.name}</span>
                        <AlertChips alerts={a.alerts} />
                      </span>
                      <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </Link>
                  ))}
                </ListCard>
                <div className="min-w-0">
                  <Upcoming />
                  <ListCard label="Check-in recenti" title="Check-in recenti" empty="Nessun check-in condiviso negli ultimi 14 giorni.">
                    {checkIns.slice(0, RECENT).map((c) => (
                      <Link
                        key={`${c.athlete_id}-${c.checkin_date}`}
                        to={`${base}/atleti/${c.athlete_id}`}
                        className="block px-4 py-3 transition-base hover:bg-muted/40 sm:px-5"
                      >
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="min-w-0 truncate text-sm font-semibold">{nameOf(c.athlete_id)}</span>
                          <span className="whitespace-nowrap text-xs text-muted-foreground">
                            {c.checkin_date === today ? "Oggi" : formatDate(c.checkin_date, "d MMM")}
                          </span>
                        </span>
                        <span className="block text-xs text-muted-foreground tabular-nums">{summary(c) || "Check-in senza valori principali"}</span>
                      </Link>
                    ))}
                  </ListCard>
                </div>
              </div>
            </>
          )}
        </>
      )}
      {isCoach && <CoachExportDialog open={exportOpen} onOpenChange={setExportOpen} />}
    </Page>
  );
}

function Figure({ to, label, value, of }: { to: string; label: string; value: number; of?: number }) {
  return (
    <div className="relative bg-card px-4 py-3 transition-base focus-within:bg-muted/40 hover:bg-muted/40 sm:px-5 sm:py-4">
      <dt className="text-xs text-muted-foreground">
        <Link to={to} className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring">
          {label}
        </Link>
      </dt>
      <dd className="font-display text-2xl font-bold tabular-nums">
        {value}
        {of !== undefined && <span className="ml-1 font-sans text-sm font-normal text-muted-foreground">su {of}</span>}
      </dd>
    </div>
  );
}

function ListCard({ label, title, count, empty, children }: {
  label: string;
  title: string;
  count?: number;
  empty: string;
  children: React.ReactNode[];
}) {
  return (
    <section aria-label={label}>
      <h2 className="mb-3 font-display text-lg font-bold">
        {title} {!!count && <span className="font-sans text-sm font-normal text-muted-foreground">{count === 1 ? "1 atleta" : `${count} atleti`}</span>}
      </h2>
      <Card className="divide-y divide-border/60 overflow-hidden">
        {children.length ? children : <p className="px-5 py-6 text-sm text-muted-foreground">{empty}</p>}
      </Card>
    </section>
  );
}
