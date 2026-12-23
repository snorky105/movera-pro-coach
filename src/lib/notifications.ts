import { supabase } from "@/integrations/supabase/client";
import { formatDate, toDay } from "@/lib/dates";
import { unwrap } from "@/lib/query";

export const notificationsKey = (userId?: string) => ["notifications", userId];
export const MAX_NOTIFICATIONS = 30;

export async function fetchNotifications(userId: string) {
  return unwrap(
    await supabase
      .from("notifications")
      .select("id, kind, actor_id, entity_id, detail, event_at, created_at, read_at, actor:profiles!notifications_actor_id_fkey(full_name)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(MAX_NOTIFICATIONS),
  );
}
export type Notification = Awaited<ReturnType<typeof fetchNotifications>>[number];

/** Segna come lette quelle fino a `until`: una arrivata nel frattempo resta da leggere. */
export async function markNotificationsRead(userId: string, until: string) {
  unwrap(
    await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", userId)
      .is("read_at", null)
      .lte("created_at", until),
  );
}

const LABELS: Record<string, string> = {
  "workout.activated": "Nuova scheda di allenamento",
  "nutrition.activated": "Nuovo piano alimentare",
  "schedule.updated": "Giorni di allenamento aggiornati",
  "appointment.created": "Nuovo appuntamento",
  "appointment.updated": "Appuntamento modificato",
  "appointment.cancelled": "Appuntamento annullato",
  "questionnaire.sent": "Questionario da compilare",
  "questionnaire.submitted": "Questionario compilato",
  "payment.received": "Pagamento ricevuto",
  "payment.failed": "Rinnovo non pagato",
  "payment.due": "Il rinnovo non è riuscito: aggiorna la carta",
};

/** Testo e destinazione. Schede, piani e giorni di allenamento riguardano sempre l'area atleta. */
export function describeNotification(n: Notification, home: string) {
  const to =
    n.kind === "workout.activated" ? "/app/atleta/schede"
    : n.kind === "nutrition.activated" ? "/app/atleta/nutrizione"
    : n.kind === "schedule.updated" ? "/app/atleta/calendario"
    : n.kind === "questionnaire.sent" ? `/app/atleta/questionari/${n.entity_id}`
    : n.kind.startsWith("payment.") ? `${n.kind === "payment.due" ? "/app/atleta" : home}/pagamenti`
    : n.kind === "questionnaire.submitted" ? `${home}/atleti/${n.actor_id}?scheda=questionari`
    : `${home}/calendario${n.event_at ? `?giorno=${toDay(new Date(n.event_at))}` : ""}`;
  return {
    label: LABELS[n.kind] ?? "Aggiornamento",
    detail: [n.detail, n.event_at && formatDate(n.event_at, "EEE d MMM, HH:mm")].filter(Boolean).join(", "),
    to,
  };
}
