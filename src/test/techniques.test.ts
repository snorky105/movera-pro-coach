import { describe, expect, it } from "vitest";
import { addTechnique, TECHNIQUES, TECHNIQUES_MAX } from "@/lib/techniques";
import { buildBlocks, copyBlocks, newExercise, toForm, type BlockData } from "@/lib/workoutForm";

describe("tecniche di intensità", () => {
  it("si aggiungono senza doppioni, con il nome dell'elenco se c'è", () => {
    expect(addTechnique([], "  drop   SET ")).toEqual(["Drop set"]);
    expect(addTechnique(["Drop set"], "drop set")).toEqual(["Drop set"]);
    expect(addTechnique(["Drop set"], "Serie della casa")).toEqual(["Drop set", "Serie della casa"]);
    expect(addTechnique([], "   ")).toEqual([]);
    expect(addTechnique(TECHNIQUES.slice(0, TECHNIQUES_MAX) as unknown as string[], "Altra")).toHaveLength(TECHNIQUES_MAX);
  });
  it("si salvano con la nota e seguono le copie", () => {
    const e = newExercise("load", "Squat", { sets: { techniques: ["Rest-pause"], techniqueNote: " ultima serie " } });
    const { blocks } = buildBlocks([{ key: "b", title: "A", notes: "", exercises: [e] }]);
    expect(blocks).toMatchObject([{ exercises: [{ techniques: ["Rest-pause"], technique_note: "ultima serie" }] }]);
    expect(toForm(copyBlocks(blocks as unknown as BlockData[]))[0].exercises[0].groups[0]).toMatchObject({ techniques: ["Rest-pause"], techniqueNote: "ultima serie" });
  });
  it("i modelli salvati prima non ne hanno", () => {
    const old = [{ title: "A", notes: null, exercises: [{ exercise_name: "Squat", kind: "load", sets: 3, reps: "5", load_kg: null, distance_m: null, duration_s: null, rest_seconds: null, rpe: null, notes: null }] }] as BlockData[];
    expect(toForm(old)[0].exercises[0].groups[0]).toMatchObject({ techniques: [], techniqueNote: "" });
  });
});
