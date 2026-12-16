import type { PlanStatus } from "@/lib/plans";

/** Chi vedrà il piano di un atleta una volta salvato. */
export const visibilityNote = (own: boolean, status?: PlanStatus) =>
  own
    ? "Le bozze le vedi solo tu. I professionisti attivi del tuo team vedono i piani che attivi."
    : status === "active"
      ? "Il piano è attivo: l'atleta vedrà subito le modifiche."
      : "L'atleta vedrà il piano solo quando lo attiverai.";

/** Campi comuni alle testate di schede e piani alimentari, come stringhe da form. */
export type PlanHeader = { title: string; description: string; start_date: string; end_date: string };

export const headerOf = (plan?: {
  title: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
}): PlanHeader => ({
  title: plan?.title ?? "",
  description: plan?.description ?? "",
  start_date: plan?.start_date ?? "",
  end_date: plan?.end_date ?? "",
});

export const headerPayload = (h: PlanHeader) => ({
  title: h.title.trim(),
  description: h.description.trim() || null,
  start_date: h.start_date || null,
  end_date: h.end_date || null,
});

export function headerError(h: PlanHeader): string | null {
  if (!h.title.trim()) return "Inserisci un titolo.";
  if (h.start_date && h.end_date && h.end_date < h.start_date) return "La data di fine precede quella di inizio.";
  return null;
}
