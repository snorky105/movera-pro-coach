import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useDraft } from "@/hooks/useDraft";
import { clearDrafts, draftKey, readDraft } from "@/lib/drafts";
import { copyBlock, copyExercise, isEmptyDay, moveItem, newBlock, newExercise, withDays } from "@/lib/workoutForm";

const key = draftKey("u", "prova");
const isList = (v: unknown): v is number[] => Array.isArray(v);
const open = (restored?: number[]) => renderHook(() => useDraft<number[]>(() => [1], { restored, storageKey: key, base: "b" }));
afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("bozza con annulla e ripristina", () => {
  it("annulla, ripristina e dimentica il futuro dopo una nuova modifica", () => {
    const { result: r } = open();
    act(() => r.current.update((s) => [...s, 2]));
    act(() => r.current.update((s) => [...s, 3]));
    act(() => r.current.undo());
    expect(r.current.state).toEqual([1, 2]);
    act(() => r.current.redo());
    expect(r.current.state).toEqual([1, 2, 3]);
    act(() => r.current.undo());
    act(() => r.current.update((s) => [...s, 9]));
    expect(r.current.canRedo).toBe(false);
  });

  it("le lettere di uno stesso campo si annullano insieme, non quelle di campi diversi", () => {
    const { result: r } = open();
    act(() => r.current.update(() => [2], "a"));
    act(() => r.current.update(() => [3], "a"));
    act(() => r.current.update(() => [4], "b"));
    act(() => r.current.undo());
    expect(r.current.state).toEqual([3]);
    act(() => r.current.undo());
    expect(r.current).toMatchObject({ state: [1], dirty: false, canUndo: false });
  });

  it("un caricamento finito dopo resta anche annullando", () => {
    const { result: r } = open();
    act(() => r.current.update((s) => [...s, 2]));
    act(() => r.current.amend((s) => [...s, 100]));
    act(() => r.current.undo());
    expect(r.current.state).toEqual([1, 100]);
  });

  it("scrive sul dispositivo a ogni modifica e pulisce quando non resta nulla", () => {
    const { result: r } = open();
    expect(localStorage.length).toBe(0);
    act(() => r.current.update(() => [5]));
    expect(readDraft(key, isList)).toMatchObject({ base: "b", state: [5] });
    act(() => r.current.undo());
    expect(readDraft(key, isList)).toBeNull();
  });

  it("senza spazio lo dice; bozze vecchie o rovinate si scartano", () => {
    const { result: r } = open();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("pieno");
    });
    act(() => r.current.update(() => [5]));
    expect(r.current.stored?.ok).toBe(false);
    vi.restoreAllMocks();
    for (const bad of ["{", JSON.stringify({ v: 1, at: Date.now() - 31 * 864e5, state: [1] }), JSON.stringify({ v: 1, at: Date.now(), state: "x" })]) {
      localStorage.setItem(key, bad);
      expect(readDraft(key, isList)).toBeNull();
      expect(localStorage.getItem(key)).toBeNull();
    }
  });

  it("uscendo si tolgono solo le bozze", () => {
    localStorage.setItem(key, "x");
    localStorage.setItem("altro", "y");
    clearDrafts();
    expect(Object.keys(localStorage)).toEqual(["altro"]);
  });
});

describe("giorni ed esercizi", () => {
  it("le copie non hanno id e prendono il nome giusto", () => {
    const e = newExercise("load", "Squat", { sets: { id: "e1", reps: "5" } });
    expect(copyExercise(e).groups[0]).toMatchObject({ id: undefined, reps: "5" });
    const b = { ...newBlock(1), id: "b1", exercises: [e] };
    const copy = copyBlock(b, 4);
    expect(copy).toMatchObject({ id: undefined, title: "Giorno 4", exercises: [{ exercise_name: "Squat", groups: [{ id: undefined }] }] });
    expect(copy.key).not.toBe(b.key);
    expect(copyBlock({ ...b, title: "Gambe" }, 2).title).toBe("Gambe (copia)");
  });

  it("cambiando il numero di giorni non si perde ciò che è scritto", () => {
    const full = { ...newBlock(2), exercises: [newExercise("load", "Squat")] };
    const blocks = [newBlock(1), full, newBlock(3)];
    expect(withDays(blocks, 5)).toHaveLength(5);
    expect(withDays(blocks, 1)).toEqual([blocks[0], full]);
    expect(blocks.map(isEmptyDay)).toEqual([true, false, true]);
  });

  it("sposta solo dentro l'elenco", () => {
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
    expect(moveItem([1, 2], 0, -1)).toEqual([1, 2]);
  });
});
