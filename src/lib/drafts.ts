// Bozze non salvate degli editor, solo su questo dispositivo: salvarle nel database cambierebbe
// sotto gli occhi dell'atleta una scheda già attiva.
const PREFIX = "movera:bozza:";
const DAYS = 30;

export const draftKey = (userId: string, scope: string) => `${PREFIX}${userId}:${scope}`;

export type StoredDraft<T> = {
  at: number;
  /** Com'era la versione salvata quando la bozza è nata. */
  base: string;
  state: T;
};

/** false se il browser non può scrivere (spazio finito, navigazione privata). */
export function storeDraft<T>(key: string, draft: StoredDraft<T>): boolean {
  try {
    localStorage.setItem(key, JSON.stringify({ v: 1, ...draft }));
    return true;
  } catch {
    return false;
  }
}

export function removeDraft(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Niente da togliere se il browser blocca la memoria locale.
  }
}

export function readDraft<T>(key: string, valid: (state: unknown) => state is T): StoredDraft<T> | null {
  try {
    const draft = JSON.parse(localStorage.getItem(key) ?? "null");
    if (draft?.v === 1 && Date.now() - draft.at < DAYS * 864e5 && valid(draft.state)) return draft;
  } catch {
    // Bozza illeggibile: si scarta.
  }
  removeDraft(key);
  return null;
}

/** All'uscita dall'account: sul dispositivo non resta nulla di ciò che riguarda gli atleti. */
export function clearDrafts() {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key);
  } catch {
    // Vedi removeDraft.
  }
}
