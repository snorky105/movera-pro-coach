import { describe, expect, it } from "vitest";
import { groupExercises } from "@/lib/exerciseGroups";
import { sessionMinutes, volumeOf } from "@/lib/training";
import { buildBlocks, copyBlocks, draftExercises, newExercise, splitSets, toForm, type BlockData, type BlockForm } from "@/lib/workoutForm";

const row = (exercise_name: string, continues = false, kind = "load") => ({ exercise_name, continues, kind });

/** Hack Squat: 2 x 6-8, poi 3 x 10-12. */
const hackSquat = (): BlockForm => {
  const e = { ...newExercise("load", "Hack Squat", { sets: { sets: "2", reps: "6-8", rest: "2'", techniques: ["Cedimento"] } }), notes: "piedi alti" };
  const [first, second] = splitSets(e);
  return { key: "b", title: "Gambe", notes: "", exercises: [{ ...e, groups: [{ ...first, id: "r1" }, { ...second, sets: "3", reps: "10-12", rest: "60-90s" }] }] };
};

describe("raggruppare le righe", () => {
  it("le righe che continuano stanno con quella prima", () => {
    const rows = [row("Hack Squat"), row("Hack squat ", true), row("Leg curl"), row("Leg curl")];
    expect(groupExercises(rows).map((g) => g.length)).toEqual([2, 1, 1]);
  });
  it("una riga rimasta orfana torna un esercizio a sé, senza perdersi", () => {
    expect(groupExercises([row("Hack Squat", true)])).toHaveLength(1);
    expect(groupExercises([row("Leg curl"), row("Hack Squat", true)])).toHaveLength(2);
    expect(groupExercises([row("Plank"), row("Plank", true, "time")])).toHaveLength(2);
    expect(groupExercises([])).toEqual([]);
  });
});

describe("serie divise nella scheda", () => {
  it("ogni gruppo è una riga con i propri parametri; nome, tipo e note sono dell'esercizio", () => {
    const { blocks } = buildBlocks([hackSquat()]);
    expect(blocks).toMatchObject([{ exercises: [
      { id: "r1", exercise_name: "Hack Squat", sets: 2, reps: "6-8", rest: "2'", rest_seconds: 120, techniques: ["Cedimento"], notes: "piedi alti", continues: false },
      { id: null, exercise_name: "Hack Squat", sets: 3, reps: "10-12", rest: "60-90s", rest_seconds: 90, techniques: [], notes: null, continues: true },
    ] }]);
  });
  it("riaprire e salvare non cambia nulla, e i modelli conservano i gruppi", () => {
    const blocks = buildBlocks([hackSquat()]).blocks as unknown as BlockData[];
    const form = toForm(blocks);
    expect(form[0].exercises).toHaveLength(1);
    expect(form[0].exercises[0].groups).toHaveLength(2);
    expect(buildBlocks(form).blocks).toEqual(blocks);
    const [copied] = buildBlocks(toForm(copyBlocks(blocks))).blocks as unknown as BlockData[];
    expect(copied.exercises.map((e) => [e.id, e.continues])).toEqual([[null, false], [null, true]]);
  });
  it("tolto il primo gruppo, il secondo diventa l'inizio e tiene le note", () => {
    const b = hackSquat();
    b.exercises[0].groups.shift();
    expect(buildBlocks([b]).blocks).toMatchObject([{ exercises: [{ reps: "10-12", continues: false, notes: "piedi alti" }] }]);
  });
  it("l'errore dice in quale gruppo", () => {
    const b = hackSquat();
    b.exercises[0].groups[1].sets = "0";
    expect(buildBlocks([b]).error).toMatch(/^Hack Squat, gruppo 2, serie/);
  });
  it("volume e durata contano tutte le serie, senza un cambio di esercizio in mezzo", () => {
    const rows = draftExercises(hackSquat());
    expect(volumeOf(rows).sets.Quadricipiti).toBe(5);
    const split = { kind: "load" as const, sets: 5, reps: "10", distance_m: null, duration_s: null, rest_seconds: 120 };
    expect(sessionMinutes([{ ...split, sets: 2 }, { ...split, sets: 3, continues: true }])).toBe(sessionMinutes([split]));
  });
});
