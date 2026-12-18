import { describe, expect, it } from "vitest";
import { restError, restLabel, restSeconds, tidyRest } from "@/lib/restText";
import { buildBlocks, copyBlocks, newExercise, toForm, type BlockData } from "@/lib/workoutForm";

describe("recupero", () => {
  it.each([
    ["90s", 90], ["90", 90], ["90 sec", 90], ['90"', 90], ["90''", 90], ["2'", 120], ["2 min", 120], ["2m", 120], ["1,5 min", 90],
    ["1'30''", 90], ["1'30\"", 90], ["1’30”", 90], ["1'30", 90], ["1:30", 90], ["1 min 30 sec", 90], ["0", 0],
    ["60-90s", 90], ["60–90", 90], ["60 - 90 sec", 90], ["2-3'", 180], ["1'30''-2'", 120], ["90s - 2 min", 120], ["da 60 a 90", null],
    ["2 a 3 min", 180], ["a sensazione", null], ["completo", null], ["1-2-3", null], ["1:75", null], ["", null],
  ])("%s", (text, seconds) => {
    expect(restSeconds(text)).toBe(seconds);
  });
  it("completa i numeri senza unità e lascia stare il resto", () => {
    expect(["90", "60 - 90", "2'", " 60-90s ", "completo", ""].map(tidyRest)).toEqual(["90s", "60-90s", "2'", "60-90s", "completo", ""]);
  });
  it("le schede di prima, con i soli secondi, si leggono ancora", () => {
    expect([restLabel({ rest: null, rest_seconds: 120 }), restLabel({ rest_seconds: null }), restLabel({ rest: "2-3'", rest_seconds: 180 })]).toEqual(["120s", null, "2-3'"]);
  });
  it("limiti", () => {
    expect(restError("Squat", "x".repeat(41))).toMatch(/40 caratteri/);
    expect(restError("Squat", "90 min")).toMatch(/un'ora/);
    expect(restError("Squat", "60-90s")).toBeNull();
  });
  it("nella scheda si salva il testo con i secondi, anche copiando da un modello", () => {
    const build = (rest: string) => buildBlocks([{ key: "b", title: "A", notes: "", exercises: [newExercise("load", "Squat", { sets: { rest } })] }]);
    const { blocks } = build("60-90s");
    expect(blocks).toMatchObject([{ exercises: [{ rest: "60-90s", rest_seconds: 90 }] }]);
    expect(build("90").blocks).toMatchObject([{ exercises: [{ rest: "90s", rest_seconds: 90 }] }]);
    expect(build("completo").blocks).toMatchObject([{ exercises: [{ rest: "completo", rest_seconds: null }] }]);
    expect(build("").blocks).toMatchObject([{ exercises: [{ rest: null, rest_seconds: null }] }]);
    expect(build("2 ore").error).toBeUndefined();
    expect(toForm(copyBlocks(blocks as unknown as BlockData[]))[0].exercises[0].groups[0].rest).toBe("60-90s");
  });
});
