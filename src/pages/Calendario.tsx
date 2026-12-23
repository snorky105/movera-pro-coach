import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { AppointmentDialog } from "@/components/agenda/AppointmentDialog";
import { AppointmentItem } from "@/components/agenda/AppointmentItem";
import { CalendarSyncDialog } from "@/components/agenda/CalendarSyncDialog";
import { PlannedDialog } from "@/components/agenda/PlannedDialog";
import { PlannedItem } from "@/components/agenda/PlannedItem";
import { ScheduleDialog } from "@/components/agenda/ScheduleDialog";
import { AthletePicker, useSelectedAthlete } from "@/components/AthletePicker";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { useLinkedAthletes } from "@/hooks/useLinkedAthletes";
import { useToday } from "@/hooks/useToday";
import {
  CALENDAR_KEY, fetchAppointments, fetchHasCoach, fetchPlanned, isCurrent, plannedTitle, type Appointment,
} from "@/lib/agenda";
import { fetchEvents, monthGrid, shiftMonth, type CalendarEvent, type EventKind } from "@/lib/calendar";
import { dayTitle, formatDate, toDay } from "@/lib/dates";
import { count } from "@/lib/numbers";
import { ROLE_HOME } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { Page } from "@/components/Page";

const WEEKDAYS = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
/** Stessi colori della pagina iniziale; il testo è sempre scuro su chiaro o bianco sul verde. */
const KINDS: Record<EventKind, { label: string; fill: string; count: [one: string, many: string] }> = {
  planned: { label: "Allenamenti in programma", fill: "bg-lane-yellow text-foreground", count: ["allenamento", "allenamenti"] },
  appointment: { label: "Appuntamenti", fill: "bg-lane-pink text-foreground", count: ["appuntamento", "appuntamenti"] },
  workout: { label: "Allenamenti svolti", fill: "bg-primary text-primary-foreground", count: ["svolto", "svolti"] },
  "check-in": { label: "Check-in", fill: "bg-lane-sky text-foreground", count: ["check-in", "check-in"] },
  measure: { label: "Misure", fill: "bg-secondary text-foreground", count: ["misura", "misure"] },
  plan: { label: "Inizio e fine piani", fill: "bg-card text-foreground ring-1 ring-inset ring-input", count: ["piano", "piani"] },
};
const MAX_IN_CELL = 3;

/** L'atleta vede i propri eventi, il professionista quelli degli atleti collegati. */
export default function Calendario() {
  const [params] = useSearchParams();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(params.get("giorno") ?? "") ? params.get("giorno") : null;
  return <CalendarView key={day} initialDay={day} />; // un link a un altro giorno riparte da lì
}

function CalendarView({ initialDay }: { initialDay: string | null }) {
  const { user, activeRole } = useAuth();
  const today = useToday();
  const [month, setMonth] = useState((initialDay ?? today).slice(0, 7));
  const [selected, setSelected] = useState(initialDay ?? today);
  const [dialog, setDialog] = useState<"schedule" | "planned" | "appointment" | "sync" | Appointment | null>(null);
  const isAthlete = activeRole === "atleta";
  const linked = useLinkedAthletes();
  const athletes = linked.data?.athletes ?? [];
  const [athlete, selectAthlete] = useSelectedAthlete(athletes);
  const ids = isAthlete ? (user ? [user.id] : []) : athlete ? [athlete.id] : athletes.map((a) => a.id);

  const days = monthGrid(month);
  const range = [days[0], days[days.length - 1]] as const;
  const events = useQuery({
    queryKey: [...CALENDAR_KEY, "events", month, ids],
    queryFn: () => fetchEvents(ids, ...range),
    enabled: ids.length > 0,
  });
  const plannedQuery = useQuery({
    queryKey: [...CALENDAR_KEY, "planned", month, ids],
    queryFn: () => fetchPlanned(ids, ...range),
    enabled: ids.length > 0,
  });
  const appointmentsQuery = useQuery({
    queryKey: [...CALENDAR_KEY, "appointments", month, user?.id, isAthlete],
    queryFn: () => fetchAppointments(isAthlete ? "athlete_id" : "professional_id", user!.id, ...range),
    enabled: !!user,
  });
  const hasCoach = useQuery({
    queryKey: [...CALENDAR_KEY, "has-coach", user?.id],
    queryFn: fetchHasCoach,
    enabled: !!user && isAthlete,
  });
  const error = linked.error ?? events.error ?? plannedQuery.error ?? appointmentsQuery.error ?? hasCoach.error;
  // Stesse regole delle policy: i giorni sono del coach o, se non c'è, dell'atleta.
  const managesPlan = isAthlete ? hasCoach.data === false : activeRole === "coach" && athletes.length > 0;

  const planned = plannedQuery.data?.filter((p) => isCurrent(p, today)) ?? [];
  const appointments = appointmentsQuery.data?.filter((a) => !athlete || a.athlete_id === athlete.id) ?? [];
  const dayOf = (a: Appointment) => toDay(new Date(a.starts_at));
  const all: CalendarEvent[] = [
    ...appointments.map((a) => ({
      day: dayOf(a), athleteId: a.athlete_id, kind: "appointment" as const,
      label: `${a.cancelled_at ? "Annullato: " : `${formatDate(a.starts_at, "HH:mm")} `}${a.title}`,
    })),
    ...planned.map((p) => ({ day: p.day, athleteId: p.athlete_id, kind: "planned" as const, label: plannedTitle(p) })),
    ...(events.data ?? []),
  ];
  const on = (day: string) => all.filter((e) => e.day === day);
  const nameOf = (id: string) => athletes.find((a) => a.id === id)?.name ?? "Atleta";
  const personOf = (a: Appointment) =>
    isAthlete ? a.professional?.full_name || "il tuo professionista"
      : athletes.find((x) => x.id === a.athlete_id)?.name ?? (a.athlete?.full_name || "Atleta");
  const trained = (athleteId: string, day: string) =>
    !!events.data?.some((e) => e.kind === "workout" && e.athleteId === athleteId && e.day === day);

  const dayAppointments = appointments.filter((a) => dayOf(a) === selected);
  const dayPlanned = planned.filter((p) => p.day === selected);
  // Lo stesso tipo di evento si scrive una volta, con accanto gli atleti.
  const dayEvents = Object.values(
    (events.data ?? []).filter((e) => e.day === selected).reduce<Record<string, CalendarEvent[]>>((groups, e) => {
      (groups[`${e.kind}-${e.label}`] ??= []).push(e);
      return groups;
    }, {}),
  );
  const loading = [events, plannedQuery, appointmentsQuery].some((q) => q.isLoading);
  const base = ROLE_HOME[activeRole === "nutrizionista" ? "nutrizionista" : "coach"];
  const forWhom = { athleteId: isAthlete ? (user?.id ?? "") : (athlete?.id ?? ""), athletes: isAthlete ? undefined : athletes };
  const many = !isAthlete && !athlete;
  /** Nella casella: con tanti atleti contano gli appuntamenti e quanti si allenano, non ogni singolo check-in. */
  const cellOf = (list: CalendarEvent[]) =>
    many
      ? (Object.keys(KINDS) as EventKind[]).flatMap((kind): { kind: EventKind; text: string }[] => {
          const own = list.filter((e) => e.kind === kind);
          if (kind === "appointment") return own.map((e) => ({ kind, text: `${e.label}, ${nameOf(e.athleteId)}` }));
          return own.length ? [{ kind, text: count(own.length, ...KINDS[kind].count) }] : [];
        }).sort((a, b) => Number(b.kind === "appointment") - Number(a.kind === "appointment"))
      : list.map((e) => ({ kind: e.kind, text: e.label }));

  const goTo = (next: string) => {
    setMonth(next);
    setSelected(next === today.slice(0, 7) ? today : `${next}-01`);
  };

  return (
    <Page>
      <PageHeader
        title="Calendario"
        description={
          isAthlete
            ? hasCoach.data
              ? "I giorni in cui ti alleni li decide il tuo coach. Qui trovi anche appuntamenti, check-in e misure."
              : "Scegli in quali giorni allenarti e con quale scheda. Qui trovi anche appuntamenti, check-in e misure."
            : "Allenamenti in programma, appuntamenti e attività dei tuoi atleti."
        }
      >
        <Button variant="outline" onClick={() => setDialog("sync")}>Calendario sul telefono</Button>
        {managesPlan && (
          <Button variant={isAthlete ? "default" : "outline"} onClick={() => setDialog("schedule")}>Programma la settimana</Button>
        )}
        {!isAthlete && athletes.length > 0 && <Button onClick={() => setDialog("appointment")}>Nuovo appuntamento</Button>}
      </PageHeader>
      {athletes.length > 0 && (
        <div className="mb-5"><AthletePicker athletes={athletes} selected={athlete} onSelect={selectAthlete} /></div>
      )}
      {error && <p className="text-sm text-destructive mb-4">Errore caricamento: {error.message}</p>}
      {!isAthlete && linked.data && athletes.length === 0 && (
        <p className="text-sm text-muted-foreground mb-4">Non hai ancora atleti collegati: il calendario è vuoto.</p>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-6 items-start">
        <Card className="overflow-hidden">
          <div className="p-4 flex items-center gap-2 border-b border-border">
            <Button variant="outline" size="icon" className="h-9 w-9" aria-label="Mese precedente" onClick={() => goTo(shiftMonth(month, -1))}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" className="h-9 w-9" aria-label="Mese successivo" onClick={() => goTo(shiftMonth(month, 1))}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <h2 className="font-display text-base sm:text-xl font-bold capitalize whitespace-nowrap ml-1 sm:ml-2" aria-live="polite">
              {formatDate(`${month}-01`, "MMMM yyyy")}
            </h2>
            <Button variant="outline" size="sm" className="ml-auto" onClick={() => goTo(today.slice(0, 7))}>Oggi</Button>
          </div>
          <div className="grid grid-cols-7">
            {WEEKDAYS.map((d) => (
              <div key={d} className="py-2 text-center text-xs text-muted-foreground border-b border-border">{d}</div>
            ))}
            {days.map((day) => {
              const list = on(day);
              const cell = cellOf(list);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelected(day)}
                  aria-pressed={day === selected}
                  aria-label={`${formatDate(day, "d MMMM")}, ${list.length === 1 ? "1 evento" : `${list.length} eventi`}`}
                  className={cn(
                    "min-h-16 md:min-h-28 min-w-0 p-1.5 md:p-2 flex flex-col gap-1 text-left align-top border-b border-r border-border/60 hover:bg-muted/30 transition-base",
                    day.slice(0, 7) !== month && "opacity-40",
                    day === selected && "bg-muted/50 ring-1 ring-inset ring-primary",
                  )}
                >
                  <span className={cn("text-sm tabular-nums", day === today && "self-start grid place-items-center min-w-6 h-6 px-1 rounded bg-primary text-primary-foreground font-bold")}>
                    {Number(day.slice(8))}
                  </span>
                  <span className="flex md:hidden flex-wrap gap-1">
                    {[...new Set(list.map((e) => e.kind))].map((kind) => <Dot key={kind} kind={kind} />)}
                  </span>
                  {cell.slice(0, MAX_IN_CELL).map((e, i) => (
                    <span key={i} className={cn("hidden w-full truncate rounded-sm px-1.5 py-0.5 text-xs font-medium leading-snug md:block", KINDS[e.kind].fill)}>
                      {e.text}
                    </span>
                  ))}
                  {cell.length > MAX_IN_CELL && (
                    <span className="hidden md:block text-xs text-muted-foreground">altri {cell.length - MAX_IN_CELL}</span>
                  )}
                </button>
              );
            })}
          </div>
          <ul aria-label="Legenda" className="flex flex-wrap gap-x-4 gap-y-1.5 px-4 py-3 text-xs text-muted-foreground">
            {Object.entries(KINDS).map(([kind, k]) => (
              <li key={kind} className="flex items-center gap-1.5"><Dot kind={kind as EventKind} /> {k.label}</li>
            ))}
          </ul>
        </Card>

        <Card className="p-5" role="region" aria-label="Eventi del giorno">
          <h2 className="mb-3 font-display text-lg font-bold">{dayTitle(selected)}</h2>
          {loading ? (
            <p className="text-sm text-muted-foreground">Caricamento...</p>
          ) : (
            on(selected).length === 0 && <p className="text-sm text-muted-foreground">Nessun evento.</p>
          )}
          {(dayAppointments.length > 0 || dayPlanned.length > 0) && (
            <ul className="divide-y divide-border/60 mb-4">
              {dayAppointments.map((a) => (
                <li key={a.id} className="py-3 first:pt-0">
                  <AppointmentItem
                    appointment={a}
                    person={personOf(a)}
                    onEdit={!isAthlete && athletes.some((x) => x.id === a.athlete_id) ? () => setDialog(a) : undefined}
                  />
                </li>
              ))}
              {dayPlanned.map((p) => (
                <li key={p.id} className="py-3 first:pt-0">
                  <PlannedItem
                    planned={p}
                    athleteName={isAthlete ? undefined : nameOf(p.athlete_id)}
                    canManage={managesPlan}
                    to={isAthlete ? "/app/atleta/schede" : `${base}/atleti/${p.athlete_id}`}
                    state={trained(p.athlete_id, p.day) ? "done" : p.day < today ? "missed" : p.day === today ? "today" : "future"}
                  />
                </li>
              ))}
            </ul>
          )}
          {dayEvents.length > 0 && (
            <ul className="space-y-2.5">
              {dayEvents.map(([first, ...rest]) => (
                <li key={`${first.kind}-${first.label}`} className="flex items-start gap-2.5 text-sm">
                  <span className="pt-1.5"><Dot kind={first.kind} /></span>
                  <span className="min-w-0">
                    <span className={isAthlete ? undefined : "font-semibold"}>{first.label}</span>
                    {!isAthlete && (
                      <span className="flex flex-wrap gap-x-3">
                        {[...new Set([first, ...rest].map((e) => e.athleteId))].map((id) => (
                          <Link key={id} className="text-muted-foreground hover:text-foreground hover:underline" to={`${base}/atleti/${id}`}>
                            {nameOf(id)}
                          </Link>
                        ))}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {managesPlan && selected >= today && (
            <Button size="sm" variant="outline" className="mt-4" onClick={() => setDialog("planned")}>Aggiungi allenamento</Button>
          )}
        </Card>
      </div>
      {dialog === "sync" ? (
        <CalendarSyncDialog onClose={() => setDialog(null)} />
      ) : dialog === "schedule" ? (
        <ScheduleDialog {...forWhom} onClose={() => setDialog(null)} />
      ) : dialog === "planned" ? (
        <PlannedDialog {...forWhom} day={selected} onClose={() => setDialog(null)} />
      ) : dialog !== null && (
        <AppointmentDialog
          athletes={athletes}
          athleteId={athlete?.id ?? ""}
          day={selected < today ? today : selected}
          appointment={dialog === "appointment" ? undefined : dialog}
          onClose={() => setDialog(null)}
        />
      )}
    </Page>
  );
}

function Dot({ kind }: { kind: EventKind }) {
  return <span className={cn("block h-2.5 w-2.5 rounded-[2px] shrink-0 ring-1 ring-foreground/50", KINDS[kind].fill)} />;
}
