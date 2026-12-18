import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { parseExercises } from "@/lib/exercisePaste";
import { buildIndex, DEFAULTS, exerciseFrom, recentExercises, replaceExercise, searchExercises, shortSets } from "@/lib/exerciseSearch";
import { defaultExerciseLibrary } from "@/lib/exercises";
import { sportDrills } from "@/lib/sports";
import { buildBlocks, newExercise, type BlockData } from "@/lib/workoutForm";

const row = (exercise_name: string, over = {}) => ({
  exercise_name, kind: "load" as const, sets: 4, reps: "6", load_kg: 80, distance_m: null, duration_s: null, rest_seconds: 120, rest: "2'", rpe: 8, notes: "solo per lui", ...over,
});
const plan = (athlete_id: string, ...exercises: BlockData["exercises"]) => ({ athlete_id, blocks: [{ title: "A", notes: null, exercises }] });
const context = { defaults: DEFAULTS, defaultKind: "load" as const };
const index = buildIndex(defaultExerciseLibrary, new Map(), []);
const names = (q: string, from = index) => searchExercises(from, q).map((o) => o.name);

describe("ricerca", () => {
  it("per nome, anche con accenti e parole in disordine, gruppo muscolare e attrezzo", () => {
    expect(names("lat")[0]).toBe("Lat machine presa larga");
    expect(names("pressa")).toContain("Leg press 45°");
    expect(names("bilanciere squat")[0]).toBe("Squat bilanciere");
    expect(names("femorali")).toEqual(["Stacco rumeno", "Leg curl"]);
    expect(names("manubri petto")).toEqual(["Panca inclinata manubri"]);
    expect(names("non esiste")).toEqual([]);
  });

  it("preferiti e recenti vengono prima; senza testo ci sono solo loro", () => {
    const recents = recentExercises([plan("a", row("Curl bilanciere"), row("Esercizio della casa"))], "a", false);
    const mine = buildIndex(defaultExerciseLibrary, recents, ["Hammer curl"]);
    expect(names("", mine)).toEqual(["Hammer curl", "Curl bilanciere", "Esercizio della casa"]);
    expect(names("curl", mine)[0]).toBe("Curl bilanciere");
    expect(mine.filter((o) => o.key === "curl bilanciere")).toHaveLength(1);
  });
});

describe("ultimi valori", () => {
  const plans = [plan("altro", row("Squat bilanciere", { reps: "12" })), plan("a", row("squat  bilanciere"))];

  it("valgono prima quelli dello stesso atleta, senza note né id", () => {
    const recent = recentExercises(plans, "a", false).get("squat bilanciere")!;
    expect(shortSets(recent)).toBe("4 x 6");
    const e = exerciseFrom({ ...index.find((o) => o.key === "squat bilanciere")!, recent }, context);
    expect(e).toMatchObject({ notes: "", groups: [{ id: undefined, sets: "4", reps: "6", rest: "2'", rpe: "8", load: "" }] });
  });

  it("il carico si ripropone solo a chi scrive per sé", () => {
    expect(recentExercises(plans, "a", true).get("squat bilanciere")!.groups[0].load).toBe("80");
    expect(recentExercises(plans, "nuovo", true).get("squat bilanciere")!.groups[0].load).toBe("");
  });
});

describe("tipo e valori proposti", () => {
  const pick = (q: string, defaultKind: "load" | "time" = "load") => exerciseFrom(searchExercises(index, q)[0] ?? { name: q }, { ...context, defaultKind });

  it("il tipo arriva dall'esercizio, o dallo sport per quelli scritti a mano", () => {
    expect(pick("Leg curl", "time")).toMatchObject({ kind: "load", groups: [{ sets: "3", reps: "8-10", rest: "90s" }] });
    expect(pick("Cyclette").kind).toBe("time");
    expect(pick("Plank")).toMatchObject({ kind: "time", groups: [{ sets: "3", duration: "0:30", reps: "" }] });
    expect(pick("Allungo in salita", "time")).toMatchObject({ kind: "time", groups: [{ sets: "1", reps: "" }] });
    const [drill] = sportDrills("running").filter((d) => d.name === "Ripetute 400 m");
    expect(exerciseFrom({ name: drill.name, library: drill }, context)).toMatchObject({ kind: "time", groups: [{ sets: "10", distance: "400 m" }] });
  });

  it("cambiando esercizio su una riga salvata restano id e valori", () => {
    const saved = newExercise("load", "Squat", { sets: { id: "e1", sets: "5", reps: "3" } });
    const next = replaceExercise(saved, pick("Leg curl"));
    expect(next).toMatchObject({ exercise_name: "Leg curl", groups: [{ id: "e1", sets: "5", reps: "3" }] });
    const fresh = replaceExercise(pick("Leg curl"), pick("Plank"));
    expect(fresh).toMatchObject({ exercise_name: "Plank", kind: "time", groups: [{ duration: "0:30" }] });
  });
});

describe("incolla da testo", () => {
  const parse = (text: string, over = {}) => parseExercises(text, { index, withLoad: false, ...context, ...over });

  it("capisce serie, ripetizioni, recupero, RPE, distanze e durate", () => {
    const rows = parse(`1. Panca piana bilanciere 4x6-8 rec 2' RPE 8\n\n- Leg curl: 3 x 12/10/8, recupero 60-90s\nRipetute 6 x 400 m rec 1:30\nPlank 3x45 sec\nCorsa lenta 10 km\nTrazioni alla sbarra 3 x max\nCrunch a terra 3x30 sec`);
    expect(rows.map((e) => [e.exercise_name, e.kind, shortSets(e), e.groups[0].rest, e.notes])).toEqual([
      ["Panca piana bilanciere", "load", "4 x 6-8", "2'", ""],
      ["Leg curl", "load", "3 x 12/10/8", "60-90s", ""],
      ["Ripetute", "time", "6 x 400 m", "1:30", ""],
      ["Plank", "time", "3 x 0:45", "60s", ""],
      ["Corsa lenta", "time", "10 km", "", ""],
      ["Trazioni alla sbarra", "load", "3 x max", "90s", ""],
      ["Crunch a terra", "load", "3 x 30 sec", "90s", ""],
    ]);
    expect(rows[0].groups[0].rpe).toBe("8");
    expect(buildBlocks([{ key: "b", title: "A", notes: "", exercises: rows }]).error).toBeUndefined();
  });

  it("ciò che non capisce va nelle note; il carico solo nelle proprie schede", () => {
    expect(parse("Squat bilanciere 5x5 80 kg fermo in basso")[0]).toMatchObject({ exercise_name: "Squat bilanciere", notes: "80 kg, fermo in basso", groups: [{ load: "" }] });
    expect(parse("Squat bilanciere 5x5 82,5 kg", { withLoad: true })[0]).toMatchObject({ notes: "", groups: [{ load: "82.5" }] });
    expect(parse("Leg press 45°")[0]).toMatchObject({ exercise_name: "Leg press 45°", groups: [{ sets: "3", reps: "8-10" }] });
    expect(parse("\n  \n123\n")).toEqual([]);
  });
});
