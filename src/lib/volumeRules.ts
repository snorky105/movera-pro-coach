import { supabase } from "@/integrations/supabase/client";
import { MUSCLES, type Muscle } from "@/lib/muscles";
import { formatNumber } from "@/lib/numbers";
import { unwrap } from "@/lib/query";

/** Come il coach conta le serie. Le quote vanno da 0 (non conta) a 1 (serie intera). */
export type VolumeRules = {
  /** Quanto vale una serie per un muscolo secondario. */
  secondary: number;
  /** Muscoli che, da secondari, hanno una quota propria. */
  muscles: Partial<Record<Muscle, number>>;
  /** Serie a settimana che il coach vuole per muscolo: minimo e massimo. */
  targets: Partial<Record<Muscle, [number, number]>>;
};

/** Mezza serie: convenzione diffusa, non una misura esatta. */
export const DEFAULT_RULES: VolumeRules = { secondary: 0.5, muscles: {}, targets: {} };

export const volumeRulesKey = (userId?: string) => ["volume-settings", userId];

/** Le righe leggibili: la propria e, per un atleta, quella del suo coach. */
export async function fetchVolumeRules() {
  const rows = unwrap(await supabase.from("volume_settings").select("user_id, secondary, muscles, targets"));
  return rows.map((r) => ({ user_id: r.user_id, rules: cleanRules(r) }));
}

/** Dal database arriva JSON: si tiene solo ciò che ha la forma giusta. */
export function cleanRules(raw: { secondary: number; muscles: unknown; targets: unknown }): VolumeRules {
  const share = (raw.muscles ?? {}) as Record<string, unknown>;
  const goals = (raw.targets ?? {}) as Record<string, unknown>;
  const rules: VolumeRules = { secondary: Number(raw.secondary), muscles: {}, targets: {} };
  for (const m of MUSCLES) {
    const s = share[m];
    if (typeof s === "number" && s >= 0 && s <= 1) rules.muscles[m] = s;
    const g = goals[m];
    if (Array.isArray(g) && g.length === 2 && g.every((n) => typeof n === "number")) rules.targets[m] = [g[0], g[1]];
  }
  return rules;
}

export async function saveVolumeRules(userId: string, rules: VolumeRules) {
  unwrap(await supabase.from("volume_settings").upsert({ user_id: userId, ...rules }));
}

/** La regola in parole, da scrivere sotto ogni conteggio. */
export function rulesText({ secondary, muscles }: VolumeRules): string {
  const base =
    secondary === 0
      ? "Conta solo il muscolo principale"
      : secondary === 1
        ? "I muscoli secondari contano una serie intera"
        : secondary === 0.5
          ? "I muscoli secondari contano mezza serie"
          : `I muscoli secondari contano il ${formatNumber(secondary * 100)}% di una serie`;
  const own = MUSCLES.filter((m) => muscles[m] !== undefined && muscles[m] !== secondary);
  return own.length ? `${base}, tranne ${own.map((m) => `${m} (${formatNumber(muscles[m]! * 100)}%)`).join(", ")}.` : `${base}.`;
}

/** Le serie rispetto all'obiettivo del coach; null se non ne ha scritto uno. */
export function againstTarget(sets: number, target?: [number, number]): "sotto" | "dentro" | "sopra" | null {
  if (!target) return null;
  return sets < target[0] ? "sotto" : sets > target[1] ? "sopra" : "dentro";
}
