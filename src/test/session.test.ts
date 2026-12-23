import { describe, expect, it } from "vitest";
import { progressOf, suggestBlock } from "@/lib/session";

const today = "2026-12-23";
const plan = {
  id: "w",
  blocks: ["a", "b", "c"].map((id) => ({ id, exercises: [{ id: `${id}1`, sets: 2 }] })),
};
const log = (workout_exercise_id: string, log_date: string) => ({ workout_exercise_id, log_date });
const due = (block_id: string | null, over = {}) => ({ plan_id: "w", block_id, day: today, ...over });
const pick = (...args: [Parameters<typeof suggestBlock>[1], Parameters<typeof suggestBlock>[2]]) => {
  const { block, planned } = suggestBlock(plan, ...args, today);
  return [block?.id, planned];
};

describe("giorno della scheda da aprire", () => {
  it("senza storico parte dal primo", () => expect(pick([], [])).toEqual(["a", false]));
  it("segue il successivo all'ultimo svolto e poi ricomincia", () => {
    expect(pick([], [log("a1", "2026-12-20")])).toEqual(["b", false]);
    expect(pick([], [log("a1", "2026-12-18"), log("c1", "2026-12-21")])).toEqual(["a", false]);
  });
  it("il calendario di oggi vince, quello di altri giorni o schede no", () => {
    expect(pick([due("c")], [log("a1", "2026-12-20")])).toEqual(["c", true]);
    expect(pick([due("c", { day: "2026-12-24" }), due("c", { plan_id: "x" })], [])).toEqual(["a", false]);
    expect(pick([due(null)], [log("a1", "2026-12-20")])).toEqual(["b", true]);
  });
  it("ciò che è già iniziato oggi vince su tutto", () => {
    expect(pick([due("c")], [log("b1", today)])).toEqual(["b", false]);
  });
  it("scheda senza giorni", () => {
    expect(suggestBlock({ id: "w", blocks: [] }, [], [], today)).toEqual({ block: undefined, planned: false });
  });
});

it("un esercizio è finito quando ogni sua riga ha tutte le serie di oggi", () => {
  const group = [{ id: "x", sets: 2 }, { id: "y", sets: null }];
  expect(progressOf(group, [log("x", today), log("x", "2026-12-22"), log("y", today)], today)).toEqual({ did: 2, total: 3, done: false });
  expect(progressOf(group, [log("x", today), log("x", today), log("y", today)], today)).toEqual({ did: 3, total: 3, done: true });
});
