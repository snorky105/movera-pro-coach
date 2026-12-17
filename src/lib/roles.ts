import type { Enums } from "@/integrations/supabase/types";

export type AppRole = Enums<"app_role">;

/** Ruoli che hanno un'area dedicata, in ordine di priorità. 'user' non ne ha una. */
export const ROLE_PRIORITY = ["admin", "coach", "nutrizionista", "atleta"] as const;
export type AreaRole = (typeof ROLE_PRIORITY)[number];

export const ROLE_HOME: Record<AreaRole, string> = {
  admin: "/app/admin",
  coach: "/app/coach",
  nutrizionista: "/app/nutrizione",
  atleta: "/app/atleta",
};

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Admin",
  coach: "Coach",
  nutrizionista: "Nutrizionista",
  atleta: "Atleta",
  user: "Utente",
};

/** Ruoli che un utente può scegliere da solo. */
export const SIGNUP_ROLES = [
  { value: "coach", label: "Coach / Personal Trainer", hint: "Segui atleti e prepari le loro schede." },
  { value: "atleta", label: "Atleta", hint: "Ti alleni, da solo o con un professionista." },
  { value: "nutrizionista", label: "Nutrizionista", hint: "Segui atleti e prepari i loro piani alimentari." },
] as const;
export type SignupRole = (typeof SIGNUP_ROLES)[number]["value"];

/** Ruoli con un'area, senza duplicati e ordinati per priorità. */
export function areaRoles(roles: AppRole[]): AreaRole[] {
  return ROLE_PRIORITY.filter((r) => roles.includes(r));
}

/** Il ruolo preferito se l'utente lo possiede ancora, altrimenti quello a priorità più alta. */
export function resolveActiveRole(roles: AppRole[], preferred: string | null): AreaRole | null {
  const available = areaRoles(roles);
  return available.find((r) => r === preferred) ?? available[0] ?? null;
}

// La chiave include l'utente: sullo stesso browser possono accedere account diversi.
const storageKey = (userId: string) => `movera.activeRole.${userId}`;

export function readStoredRole(userId: string): string | null {
  try {
    return localStorage.getItem(storageKey(userId));
  } catch {
    return null; // storage bloccato dal browser
  }
}

export function storeRole(userId: string, role: AreaRole) {
  try {
    localStorage.setItem(storageKey(userId), role);
  } catch {
    // storage bloccato dal browser: la scelta vale solo per questa sessione
  }
}
