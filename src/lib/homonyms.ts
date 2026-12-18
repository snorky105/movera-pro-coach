import { formatDate } from "@/lib/dates";

type Person = { id: string; name: string; email: string | null; since?: string | null };

const sameName = (name: string) => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("it");

/**
 * Aggiunge un dettaglio al nome solo quando due persone si chiamano allo stesso modo: l'email con
 * cui sono state invitate o, se manca, la data del collegamento. I dati sono sempre legati all'id:
 * questo serve a chi legge per non scegliere la persona sbagliata.
 */
export function distinguish<T extends Person>(people: T[]): T[] {
  const count = (keys: string[]) => {
    const map = new Map<string, number>();
    for (const k of keys) map.set(k, (map.get(k) ?? 0) + 1);
    return map;
  };
  const names = count(people.map((p) => sameName(p.name)));
  const labelled = people.map((p) => {
    if (names.get(sameName(p.name)) === 1 || p.name === p.email) return p;
    const detail = p.email || (p.since ? `collegato dal ${formatDate(p.since)}` : `codice ${p.id.slice(0, 4)}`);
    return { ...p, name: `${p.name} (${detail})` };
  });
  // Omonimi collegati lo stesso giorno e senza email: resta il codice.
  const labels = count(labelled.map((p) => p.name));
  return labelled.map((p) => (labels.get(p.name) === 1 ? p : { ...p, name: `${p.name}, codice ${p.id.slice(0, 4)}` }));
}
