import { useEffect, useReducer, useState } from "react";
import { removeDraft, storeDraft } from "@/lib/drafts";

const LIMIT = 100;
const SAME_FIELD_MS = 1500;

type History<T> = { past: T[]; present: T; future: T[]; tag: string | null; at: number };
type Change<T> = (state: T) => T;
type Action<T> =
  | { type: "update"; change: Change<T>; tag: string | null; at: number }
  | { type: "amend"; change: Change<T> }
  | { type: "undo" }
  | { type: "redo" };

export function historyReducer<T>(h: History<T>, a: Action<T>): History<T> {
  if (a.type === "undo") {
    if (!h.past.length) return h;
    return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], tag: null, at: 0 };
  }
  if (a.type === "redo") {
    if (!h.future.length) return h;
    return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), tag: null, at: 0 };
  }
  if (a.type === "amend")
    return { ...h, past: h.past.map(a.change), present: a.change(h.present), future: h.future.map(a.change) };
  const present = a.change(h.present);
  if (present === h.present) return h;
  // Le lettere scritte di seguito nello stesso campo si annullano insieme.
  const merge = a.tag !== null && a.tag === h.tag && a.at - h.at < SAME_FIELD_MS;
  return { past: merge ? h.past : [...h.past, h.present].slice(-LIMIT), present, future: [], tag: a.tag, at: a.at };
}

/**
 * Stato di un editor con annulla e ripristina, copiato a ogni modifica in una bozza sul dispositivo.
 * `restored` è una bozza ripresa: annullando si torna alla versione salvata.
 */
export function useDraft<T>(initial: () => T, { restored, storageKey, base }: { restored?: T; storageKey: string; base: string }) {
  const [first] = useState(initial);
  const [history, dispatch] = useReducer(historyReducer<T>, null, () => ({
    past: restored === undefined ? [] : [first],
    present: restored === undefined ? first : restored,
    future: [],
    tag: null,
    at: 0,
  }));
  const { present } = history;
  const dirty = present !== first;
  const [stored, setStored] = useState<{ at: number; ok: boolean } | null>(null);

  useEffect(() => {
    if (!dirty) {
      removeDraft(storageKey);
      setStored(null);
      return;
    }
    const at = Date.now();
    setStored({ at, ok: storeDraft(storageKey, { at, base, state: present }) });
  }, [present, dirty, storageKey, base]);

  return {
    state: present,
    dirty,
    stored,
    /** `tag` riconosce il campo in cui si sta scrivendo. */
    update: (change: Change<T>, tag: string | null = null) => dispatch({ type: "update", change, tag, at: Date.now() }),
    /** Per ciò che finisce dopo, come un caricamento: vale in tutta la cronologia e non si annulla. */
    amend: (change: Change<T>) => dispatch({ type: "amend", change }),
    undo: () => dispatch({ type: "undo" }),
    redo: () => dispatch({ type: "redo" }),
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    discard: () => removeDraft(storageKey),
  };
}
