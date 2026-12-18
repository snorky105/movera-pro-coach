import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { unwrap } from "@/lib/query";
import { ROLE_LABELS } from "@/lib/roles";

// Il generatore dei tipi segna sempre valorizzate le colonne di una RETURNS TABLE.
type Row = Database["public"]["Functions"]["get_activity"]["Returns"][number];
export type Activity = Omit<Row, "actor_name" | "subject_name" | "detail"> &
  Record<"actor_name" | "subject_name" | "detail", string | null>;

export const ACTIVITY_PAGE = 50;

/** Filtro -> prefissi di `action`, separati da virgola. */
export const CATEGORIES: Record<string, string> = {
  "Schede e piani": "workout,nutrition",
  Collaborazioni: "assignment,invitation",
  "Profilo e vetrina": "profile,sponsorship",
  Ruoli: "role",
  Accessi: "access",
  Account: "account",
};

const LABELS: Record<string, string> = {
  "workout.created": "Bozza di scheda creata",
  "workout.updated": "Scheda modificata",
  "workout.activated": "Scheda attivata",
  "workout.archived": "Scheda archiviata",
  "workout.deleted": "Scheda eliminata",
  "nutrition.created": "Bozza di piano alimentare creata",
  "nutrition.updated": "Piano alimentare modificato",
  "nutrition.activated": "Piano alimentare attivato",
  "nutrition.archived": "Piano alimentare archiviato",
  "nutrition.deleted": "Piano alimentare eliminato",
  "assignment.invited": "Invito inviato",
  "assignment.requested": "Richiesta di collaborazione inviata",
  "assignment.accepted": "Collaborazione accettata",
  "assignment.declined": "Collaborazione rifiutata",
  "assignment.cancelled": "Invito o richiesta annullati",
  "assignment.paused": "Condivisione sospesa",
  "assignment.resumed": "Condivisione riattivata",
  "assignment.ended": "Collaborazione terminata",
  "assignment.reopened": "Invito riaperto",
  "invitation.sent": "Invito inviato via email",
  "invitation.cancelled": "Invito via email annullato",
  "access.login": "Accesso effettuato",
  "access.password": "Password modificata",
  "account.deleted": "Account eliminato da un amministratore",
  "role.added": "Ruolo assegnato",
  "role.removed": "Ruolo rimosso",
  "profile.updated": "Profilo vetrina modificato",
  "profile.listed": "Profilo pubblicato in vetrina",
  "profile.unlisted": "Profilo tolto dalla vetrina",
  "sponsorship.granted": "Sponsorizzazione attivata",
  "sponsorship.revoked": "Sponsorizzazione disattivata",
};

const TYPES: Record<string, string> = { coaching: "Coaching", nutrition: "Nutrizione" };

export function describeActivity(a: Activity) {
  const isPlan = /^(workout|nutrition)\./.test(a.action);
  const detail = a.detail && (isPlan ? `"${a.detail}"` : (TYPES[a.detail] ?? (ROLE_LABELS as Record<string, string>)[a.detail] ?? a.detail));
  return {
    label: LABELS[a.action] ?? a.action,
    detail: detail || null,
    actor: a.is_mine ? "Tu" : (a.actor_name ?? "Utente non disponibile"),
    subject: a.about_me ? "Te" : a.subject_name,
  };
}

/** Una pagina del registro, dalla voce più recente. `before` è l'id dell'ultima già letta. */
export async function fetchActivity(all: boolean, category: string | null, before: number | null): Promise<Activity[]> {
  return unwrap(
    await supabase.rpc("get_activity", {
      p_all: all,
      p_category: category,
      p_before: before,
      p_limit: ACTIVITY_PAGE,
    }),
  );
}
