import { describe, expect, it } from "vitest";
import { applyToDay, applyToSets, blockErrors, blockTips, buildBlocks, newExercise, splitSets, type BlockForm, type ExerciseForm } from "@/lib/workoutForm";

const day = (...exercises: ExerciseForm[]): BlockForm => ({ key: "b", id: "b1", title: "Giorno 1", notes: "", exercises });
const squat = (sets = {}) => newExercise("load", "Squat", { sets: { id: "e1", reps: "5", ...sets } });

describe("errori e suggerimenti", () => {
  it("ogni errore indica il campo, l'esercizio e il gruppo", () => {
    const e = squat({ sets: "0", rpe: "11", rest: "2 ore e mezza".repeat(5) });
    const errors = blockErrors([day(e)]);
    expect(errors.map((i) => i.field)).toEqual(["sets", "rpe", "rest"]);
    expect(errors[0]).toMatchObject({
      level: "error", block: "b", exercise: e.key, group: e.groups[0].key,
      message: "Squat, serie: inserisci un valore tra 1 e 50.", text: "Serie: inserisci un valore tra 1 e 50.",
    });
    expect(buildBlocks([day(e)]).error).toBe(errors[0].message);
  });

  it("controlla solo i campi del tipo scelto", () => {
    const run = newExercise("time", "Corsa", { sets: { load: "abc", reps: "x", distance: "tanto", duration: "1:99" } });
    expect(blockErrors([day(run)]).map((i) => i.field)).toEqual(["load", "distance", "duration"]);
    expect(blockErrors([day({ ...run, kind: "load" })]).map((i) => i.field)).toEqual(["load"]);
  });

  it("nome del giorno e dell'esercizio sono obbligatori", () => {
    expect(blockErrors([{ ...day(newExercise("load")), title: " " }]).map((i) => i.field)).toEqual(["title", "name"]);
  });

  it("i suggerimenti non impediscono di salvare", () => {
    const blocks = [day(squat(), squat({ id: undefined, reps: "" }), newExercise("time", "Corsa")), { ...day(), key: "c", title: "Giorno 2" }];
    expect(blockTips(blocks).map((i) => i.message)).toEqual([
      "Giorno 1: Squat compare più volte.", "Giorno 1, Squat: mancano le ripetizioni.",
      "Giorno 1, Corsa: mancano distanza e durata.", "Giorno 2: nessun esercizio.",
    ]);
    expect(buildBlocks(blocks).error).toBeUndefined();
  });
});

describe("applica a tutte", () => {
  it("le serie: cambiano i parametri, non gli id né il numero di serie", () => {
    const e = squat({ sets: "2", rest: "2'" });
    e.groups = splitSets(e);
    e.groups[1] = { ...e.groups[1], id: "e2", sets: "3", reps: "12", rest: "60s", rpe: "9" };
    expect(applyToSets(e, e.groups[1])).toMatchObject([{ id: "e1", sets: "2", reps: "12", rest: "60s", rpe: "9" }, { id: "e2", sets: "3", reps: "12" }]);
  });

  it("il giorno: solo esercizi dello stesso tipo e con serie uguali", () => {
    const from = squat({ sets: "4", reps: "6", rest: "3'", rpe: "8" });
    const split = squat({ id: "e3" });
    split.groups = splitSets(split);
    const run = newExercise("time", "Corsa", { sets: { rest: "60s" } });
    const [, curl, other, cardio] = applyToDay([from, squat({ id: "e2" }), split, run], from);
    expect(curl.groups).toMatchObject([{ id: "e2", sets: "4", reps: "6", rest: "3'", rpe: "8" }]);
    expect(other).toBe(split);
    expect(cardio).toBe(run);
  });
});
