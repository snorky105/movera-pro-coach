/** Tecniche proposte. Nel database sono testo: il coach ne può scrivere altre. */
export const TECHNIQUES = [
  "Drop set", "Rest-pause", "Superset", "Serie gigante", "Cedimento", "Ripetizioni forzate", "Ripetizioni negative",
  "Ripetizioni parziali", "Myo-reps", "Cluster set", "Piramidale", "Back-off set", "Pre-affaticamento", "Fermo isometrico",
  "Tempo controllato",
] as const;

export const TECHNIQUE_MAX = 40;
export const TECHNIQUES_MAX = 8;
export const TECHNIQUE_NOTE_MAX = 300;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Aggiunge una tecnica scritta a mano, senza doppioni e con il nome dell'elenco se c'è già. */
export function addTechnique(chosen: string[], text: string): string[] {
  const name = text.trim().replace(/\s+/g, " ").slice(0, TECHNIQUE_MAX);
  if (!name || chosen.length >= TECHNIQUES_MAX || chosen.some((t) => same(t, name))) return chosen;
  return [...chosen, TECHNIQUES.find((t) => same(t, name)) ?? name];
}
