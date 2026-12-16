import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/hooks/useAuth";
import { useLinkedAthletes } from "@/hooks/useLinkedAthletes";
import { formatDate } from "@/lib/dates";
import {
  describeNotification, fetchNotifications, MAX_NOTIFICATIONS, markNotificationsRead, notificationsKey,
} from "@/lib/notifications";
import { ROLE_HOME } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { athleteTeamKey, fetchAthleteTeam } from "@/pages/AthleteTeam";

/** Inviti o richieste che aspettano una risposta nel ruolo in uso, più gli avvisi dell'utente. */
export function NotificationBell() {
  const { user, activeRole } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const linked = useLinkedAthletes();
  const team = useQuery({
    queryKey: athleteTeamKey(user?.id),
    queryFn: () => fetchAthleteTeam(user!.id),
    enabled: !!user && activeRole === "atleta",
  });
  const visible = !!activeRole && activeRole !== "admin";
  const { data: list = [], error } = useQuery({
    queryKey: notificationsKey(user?.id),
    queryFn: () => fetchNotifications(user!.id),
    enabled: !!user && visible,
    refetchInterval: 60_000,
  });
  const markRead = useMutation({
    mutationFn: (until: string) => markNotificationsRead(user!.id, until),
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationsKey(user?.id) }),
  });
  if (!visible) return null;

  const home = ROLE_HOME[activeRole];
  const toAnswer =
    activeRole === "atleta"
      ? (team.data ?? []).filter((a) => a.status === "pending" && a.initiated_by === "professional").length
      : (linked.data?.requests ?? 0);
  const unread = list.filter((n) => !n.read_at).length;
  const count = toAnswer + unread;

  // Si segnano alla chiusura, così mentre si legge si distinguono ancora le nuove.
  const change = (next: boolean) => {
    setOpen(next);
    if (!next && unread) markRead.mutate(list[0].created_at);
  };

  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative h-9 w-9"
          aria-label={count ? `Notifiche: ${count} da leggere` : "Notifiche"}
        >
          <Bell className="h-4 w-4" />
          {count > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-lane-yellow text-foreground font-semibold text-[10px] leading-4 text-center">
              {list.length === MAX_NOTIFICATIONS && unread === MAX_NOTIFICATIONS ? `${count}+` : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-0" aria-label="Notifiche">
        <h2 className="px-4 py-3 font-display font-bold border-b border-border/60">Notifiche</h2>
        <div className="max-h-[60vh] overflow-y-auto divide-y divide-border/60">
          {toAnswer > 0 && (
            <Link
              to={`${home}/${activeRole === "atleta" ? "team" : "vetrina"}`}
              onClick={() => change(false)}
              className="block px-4 py-3 text-sm font-medium hover:bg-muted/50"
            >
              {activeRole === "atleta" ? "Inviti" : "Richieste"} da rispondere: {toAnswer}
            </Link>
          )}
          {error && <p className="px-4 py-3 text-sm text-destructive">Notifiche non disponibili: {error.message}</p>}
          {!error && !count && !list.length && (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nessuna notifica.</p>
          )}
          {list.map((n) => {
            const { label, detail, to } = describeNotification(n, home);
            return (
              <Link key={n.id} to={to} onClick={() => change(false)} className="flex gap-3 px-4 py-3 hover:bg-muted/50">
                <span className={cn("mt-1.5 h-2 w-2 rounded-full shrink-0", !n.read_at && "bg-primary")} />
                <span className="min-w-0">
                  <span className={cn("block text-sm", !n.read_at && "font-medium")}>
                    {label}{!n.read_at && <span className="sr-only"> (nuova)</span>}
                  </span>
                  {detail && <span className="block text-sm text-muted-foreground break-words">{detail}</span>}
                  <span className="block text-xs text-muted-foreground mt-0.5">
                    {[n.actor?.full_name, formatDate(n.created_at, "d MMM, HH:mm")].filter(Boolean).join(", ")}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
