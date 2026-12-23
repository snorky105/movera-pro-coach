import { useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { AlertChips } from "@/components/AlertChips";
import { Initials } from "@/components/Initials";
import { LoadError } from "@/components/LoadError";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { LinkedAthlete } from "@/hooks/useLinkedAthletes";
import { useRosterStatus } from "@/hooks/useRosterStatus";
import type { AssignmentType } from "@/lib/assignments";
import { formatDate } from "@/lib/dates";
import { formatNumber } from "@/lib/numbers";
import { weeklyChange } from "@/lib/weight";

const SEARCH_FROM = 8;
const COLUMNS = "md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_7rem_9rem_1rem] md:items-center md:gap-4";
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Atleti attivi: per ognuno il piano in corso, l'ultimo check-in e cosa richiede attenzione. */
export function RosterList({ athletes, blocked, type, basePath }: {
  athletes: LinkedAthlete[];
  /** Senza consenso: i loro dati non arrivano, quindi niente segnalazioni. */
  blocked: string[];
  type: AssignmentType;
  basePath: string;
}) {
  const [search, setSearch] = useState("");
  const { today, checkIns, plans, alerts, isPending, error } = useRosterStatus(athletes, type);
  const shown = athletes.filter((a) => plain(a.name).includes(plain(search.trim())));

  return (
    <div className="space-y-3">
      {athletes.length >= SEARCH_FROM && (
        <div className="relative max-w-sm">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input type="search" aria-label="Cerca un atleta" placeholder="Cerca un atleta" className="bg-card pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      )}
      {error && <LoadError error={error} />}
      <Card className="divide-y divide-border/60 overflow-hidden">
        <div aria-hidden className={`hidden px-5 py-2.5 text-xs text-muted-foreground ${COLUMNS}`}>
          <span>Atleta</span>
          <span>{type === "coaching" ? "Scheda attiva" : "Piano attivo"}</span>
          <span>Check-in</span>
          <span>Peso, 7 giorni</span>
        </div>
        {shown.map((a) => {
          const noConsent = blocked.includes(a.id);
          const own = checkIns.filter((c) => c.athlete_id === a.id);
          const weight = own.find((c) => c.weight_kg !== null)?.weight_kg;
          const change = weeklyChange(own, today);
          const plan = plans.find((p) => p.athlete_id === a.id && p.status === "active");
          const flags = noConsent ? [] : alerts.filter((x) => x.athleteId === a.id);
          const last = own[0] && (own[0].checkin_date === today ? "Oggi" : formatDate(own[0].checkin_date, "d MMM"));
          return (
            <Link key={a.id} to={`${basePath}/atleti/${a.id}`} className={`relative block px-4 py-3 transition-base hover:bg-muted/40 md:px-5 ${COLUMNS}`}>
              <span className="flex min-w-0 items-center gap-3 pr-6 md:pr-0">
                <Initials name={a.name} />
                <span className="min-w-0 space-y-1">
                  <span className="block break-words text-sm font-semibold">{a.name}</span>
                  {noConsent && <Badge variant="outline">Manca il consenso</Badge>}
                  {flags.length > 0 && <AlertChips alerts={flags} />}
                </span>
              </span>
              {!noConsent && isPending && <Skeleton className="ml-12 mt-2 h-4 w-40 md:ml-0 md:mt-0" />}
              {!noConsent && !isPending && !error && (
                <>
                  <span className="mt-1 block truncate pl-12 text-sm text-muted-foreground md:mt-0 md:pl-0 md:text-foreground">{plan?.title}</span>
                  <span className="mt-0.5 inline-block pl-12 text-xs tabular-nums text-muted-foreground md:mt-0 md:pl-0 md:text-sm md:text-foreground">
                    {last && <span className="md:hidden">Check-in: </span>}
                    {last ?? <span className="hidden md:inline">-</span>}
                  </span>
                  <span className="ml-3 text-xs tabular-nums text-muted-foreground md:ml-0 md:text-sm md:text-foreground">
                    {weight ? `${formatNumber(weight)} kg` : <span className="hidden md:inline">-</span>}
                    {change !== null && (
                      <span className="text-muted-foreground"> ({change > 0 ? "+" : ""}{formatNumber(change, 1)})</span>
                    )}
                  </span>
                </>
              )}
              <ChevronRight aria-hidden className="absolute right-4 top-5 h-4 w-4 text-muted-foreground md:static md:col-start-5" />
            </Link>
          );
        })}
        {shown.length === 0 && (
          <p className="px-5 py-6 text-sm text-muted-foreground">
            {athletes.length ? `Nessun atleta con "${search.trim()}" nel nome.` : "Nessun atleta collegato. Invitane uno per iniziare."}
          </p>
        )}
      </Card>
    </div>
  );
}
