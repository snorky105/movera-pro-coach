import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import type { AssignmentType } from "@/lib/assignments";
import { flushEmails } from "@/lib/notify";
import { fetchAll, unwrap } from "@/lib/query";

export type ProfessionalProfile = Tables<"professional_profiles">;
export type ProfessionalRole = "coach" | "nutrizionista";

export const SPONSOR_DAYS = 30;
export const directoryKey = ["directory"];
export const ownProfileKey = (userId: string | undefined, role: ProfessionalRole) => ["showcase", userId, role];
export const athleteRequestsKey = (userId: string | undefined, type: AssignmentType) => ["athlete-requests", userId, type];

export const typeOfRole = (role: ProfessionalProfile["role_type"]): AssignmentType =>
  role === "nutrizionista" ? "nutrition" : "coaching";

type Sponsorship = Pick<ProfessionalProfile, "is_sponsored" | "sponsored_until">;

/** `is_sponsored` da solo non basta: la sponsorizzazione scade. */
export const isSponsored = (p: Sponsorship, now = Date.now()) =>
  p.is_sponsored && p.sponsored_until !== null && Date.parse(p.sponsored_until) > now;

/** Nuova scadenza: i giorni si sommano a una sponsorizzazione ancora attiva. */
export function extendSponsorship(p: Sponsorship, now = Date.now()) {
  const start = isSponsored(p, now) ? Date.parse(p.sponsored_until!) : now;
  return new Date(start + SPONSOR_DAYS * 864e5).toISOString();
}

/** Prima gli sponsorizzati in corso, poi gli specializzati nello sport cercato, poi per nome. */
export function sortDirectory<T extends Sponsorship & Pick<ProfessionalProfile, "display_name" | "specialized_sports">>(
  profiles: T[],
  sport: string | null = null,
  now = Date.now(),
): T[] {
  const expert = (p: T) => Number(sport !== null && p.specialized_sports.includes(sport));
  return [...profiles].sort(
    (a, b) =>
      Number(isSponsored(b, now)) - Number(isSponsored(a, now)) ||
      expert(b) - expert(a) ||
      a.display_name.localeCompare(b.display_name, "it"),
  );
}

const fold = (s: string) => s.trim().toLocaleLowerCase("it");

/** Valori distinti senza badare a maiuscole e spazi, nell'ordine in cui compaiono. */
function unique(values: (string | null)[]): string[] {
  const seen = new Map<string, string>();
  for (const v of values) if (v?.trim() && !seen.has(fold(v))) seen.set(fold(v), v.trim());
  return [...seen.values()];
}

export const filterOptions = (values: (string | null)[]) => unique(values).sort((a, b) => a.localeCompare(b, "it"));

/** "Forza, forza , Cut" -> ["Forza", "Cut"] */
export const parseSpecialties = (text: string) => unique(text.split(","));

export type DirectoryFilters = {
  role: ProfessionalRole | null;
  specialty: string | null;
  sport: string | null;
  online: boolean;
  city: string | null;
};

export function filterDirectory<
  T extends Pick<ProfessionalProfile, "role_type" | "specialties" | "sports" | "works_online" | "city">,
>(profiles: T[], f: DirectoryFilters): T[] {
  return profiles.filter(
    (p) =>
      (!f.role || p.role_type === f.role) &&
      (!f.specialty || p.specialties.some((s) => fold(s) === fold(f.specialty!))) &&
      (!f.sport || p.sports.includes(f.sport)) &&
      (!f.online || p.works_online) &&
      (!f.city || fold(p.city ?? "") === fold(f.city)),
  );
}

export const fetchOwnProfile = async (userId: string, role: ProfessionalRole) =>
  unwrap(
    await supabase
      .from("professional_profiles")
      .select("*")
      .eq("user_id", userId)
      .eq("role_type", role)
      .maybeSingle(),
  );

export const fetchDirectory = () =>
  fetchAll((from, to) =>
    supabase.from("professional_profiles").select("*").eq("is_listed", true).order("id").range(from, to),
  );

export async function requestProfessional(professionalId: string, type: AssignmentType) {
  unwrap(await supabase.rpc("request_professional", { p_professional_id: professionalId, p_type: type }));
  flushEmails();
}
