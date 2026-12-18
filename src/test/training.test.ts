import { describe, expect, it } from "vitest";
import { defaultExerciseLibrary } from "@/lib/exercises";
import { guessMuscles, MUSCLES, musclesOf } from "@/lib/muscles";
import {
  doneVolume, estimatedMax, exerciseHistories, formatMinutes, mondayOf, newRecord, repsSeconds, sessionMinutes, volumeOf,
  type TrainingLog,
} from "@/lib/training";
import { buildBlocks, copyBlocks, draftExercises, newExercise, toForm } from "@/lib/workoutForm";

const lift = (exercise_name: string, sets: number | null, over = {}) => ({ exercise_name, kind: "load" as const, sets, ...over });
const log = (over: Partial<TrainingLog>): TrainingLog => ({
  id: crypto.randomUUID(), workout_exercise_id: null, exercise_name: "Panca piana", log_date: "2026-12-14", reps: 8, load_kg: 80, duration_s: null, ...over,
});

describe("muscoli dal nome", () => {
  it("concorda con la libreria per ogni esercizio predefinito", () => {
    const wrong = defaultExerciseLibrary
      .filter((e) => e.group !== "Cardio" && guessMuscles(e.name)?.primary !== e.group)
      .map((e) => `${e.name}: ${guessMuscles(e.name)?.primary}`);
    expect(wrong).toEqual([]);
  });
  it.each([
    ["Rematore su panca inclinata", "Schiena"], ["Curl su panca 45°", "Bicipiti"], ["Calf alla leg press", "Polpacci"],
    ["LEG CURL sdraiato", "Femorali"], ["Stacco a gambe tese", "Femorali"], ["Stacco da terra", "Schiena"],
    ["Croci inverse ai cavi", "Spalle"], ["Panca stretta", "Tricipiti"], ["Alzate laterali su panca", "Spalle"],
    ["Lat pulldown", "Schiena"], ["Push-down corda", "Tricipiti"], ["Pressa 45", "Quadricipiti"], ["Wrist curl", undefined],
    ["Adduttori alla macchina", undefined], ["Esercizio inventato", undefined],
  ])("%s", (name, muscle) => {
    expect(guessMuscles(name)?.primary).toBe(muscle);
  });
  it("la scelta del coach vale più del nome", () => {
    expect(musclesOf({ exercise_name: "Squat", muscle: "Glutei", secondary_muscles: ["Glutei", "Core"] })).toEqual({ primary: "Glutei", secondary: ["Core"] });
    expect(musclesOf({ exercise_name: "Squat", muscle: null })?.primary).toBe("Quadricipiti");
  });
  it("i muscoli coincidono con quelli ammessi dal database", () => {
    const files = import.meta.glob<string>("/supabase/migrations/*_exercise_muscles.sql", { query: "?raw", import: "default", eager: true });
    const list = MUSCLES.map((m) => `'${m}'`).join(", ");
    expect(Object.values(files)[0].split(list)).toHaveLength(3);
  });
});

describe("volume", () => {
  it("una serie al principale, mezza ai secondari; sconosciuti segnalati solo se di forza", () => {
    const v = volumeOf([lift("Panca piana", 4), lift("Curl manubri", 3), lift("Boh", 3), lift("", 5), lift("Squat", null), { ...lift("Corsa", 1), kind: "time" }]);
    expect(v).toEqual({ sets: { Petto: 4, Tricipiti: 2, Spalle: 2, Bicipiti: 3 }, unknown: ["Boh"] });
  });
  it("le serie fatte usano i muscoli della scheda, ma non se l'esercizio è stato sostituito", () => {
    const plan = [{ id: "e1", exercise_name: "Macchina X", kind: "load" as const, muscle: "Petto", secondary_muscles: [] }];
    const logs = [
      log({ workout_exercise_id: "e1", exercise_name: "Macchina X" }),
      log({ workout_exercise_id: "e1", exercise_name: "Leg curl" }),
      log({ workout_exercise_id: "e1", exercise_name: "Macchina X", reps: 0 }),
    ];
    expect(doneVolume(logs, plan).sets).toEqual({ Petto: 1, Femorali: 1 });
  });
  it("la settimana inizia di lunedì", () => {
    expect(["2026-12-14", "2026-12-17", "2026-12-20"].map(mondayOf)).toEqual(["2026-12-14", "2026-12-14", "2026-12-14"]);
  });
});

describe("durata stimata", () => {
  const ex = { kind: "load" as const, sets: 4, reps: "8-12", distance_m: null, duration_s: null, rest_seconds: 120 };
  it("legge le ripetizioni in ogni forma", () => {
    expect(["10", "8-12", "12/10/8", "6+6", "30 sec", "max", null].map(repsSeconds)).toEqual([30, 30, 30, 36, 30, 30, 30]);
  });
  it("somma lavoro, recuperi e cambi di esercizio", () => {
    expect(sessionMinutes([])).toBeNull();
    // 4x30 + 3x120 = 480 s a esercizio, più 4 cambi da 120 s: 48 minuti.
    expect(sessionMinutes([ex, ex, ex, ex, ex])).toBe(50);
    // 6x400 m a mezzo secondo al metro più 5x90: 1650 s.
    expect(sessionMinutes([{ ...ex, kind: "time", sets: 6, reps: null, distance_m: 400, rest_seconds: 90 }])).toBe(30);
    const long = { ...ex, kind: "time" as const, sets: 1, reps: null, distance_m: 10000, rest_seconds: null };
    expect(sessionMinutes([ex, long])).toBeNull(); // a piedi o in bici? non si sa
    expect(sessionMinutes([{ ...long, duration_s: 3000 }])).toBe(50);
    expect([45, 60, 75].map(formatMinutes)).toEqual(["45 min", "1 h", "1 h 15 min"]);
  });
});

describe("progressi e record", () => {
  it("massimale stimato solo fino a 12 ripetizioni", () => {
    expect([estimatedMax({ reps: 1, load_kg: 100 }), estimatedMax({ reps: 13, load_kg: 50 }), estimatedMax({ reps: 5, load_kg: null })]).toEqual([100, null, null]);
    expect(estimatedMax({ reps: 10, load_kg: 90 })).toBeCloseTo(120);
  });
  it("unisce lo stesso esercizio scritto in modo diverso e ordina per giorno", () => {
    const [first, second] = exerciseHistories([
      log({ log_date: "2026-12-14", load_kg: 85, reps: 5 }), log({ log_date: "2026-12-07", exercise_name: " panca PIANA", reps: 10 }),
      log({ log_date: "2026-12-07", reps: 8 }), log({ exercise_name: "Trazioni", load_kg: null, reps: 9 }),
    ]);
    expect(first.sessions).toMatchObject([{ day: "2026-12-07", load: 80, volume: 1440 }, { day: "2026-12-14", load: 85, volume: 425 }]);
    expect(second.sessions).toEqual([{ day: "2026-12-14", max: null, load: null, volume: null, reps: 9 }]);
  });
  it("il record richiede un confronto e un miglioramento vero", () => {
    const s = (reps: number, load_kg: number | null) => ({ reps, load_kg });
    expect(newRecord([], [s(5, 100)])).toBeNull();
    expect(newRecord([s(5, 100)], [s(5, 100)])).toBeNull();
    expect(newRecord([s(5, 100)], [s(3, 102.5)])).toMatch(/102,5 kg/);
    expect(newRecord([s(5, 100)], [s(6, 100)])).toMatch(/massimale stimato 120 kg/);
    expect(newRecord([s(8, null)], [s(9, null)])).toMatch(/9 ripetizioni/);
    expect(newRecord([s(8, 100)], [s(20, 60)])).toBeNull();
  });
});

describe("muscoli nella scheda", () => {
  it("si salvano solo se scelti a mano e seguono le copie", () => {
    const block = { key: "b", title: "A", notes: "", exercises: [newExercise("load", "Squat"), newExercise("load", "Macchina X", { muscle: "Petto" })] };
    const built = buildBlocks([block]).blocks as { exercises: object[] }[];
    expect(built[0].exercises).toMatchObject([{ muscle: null, secondary_muscles: null }, { muscle: "Petto", secondary_muscles: [] }]);
    const back = toForm(copyBlocks(built as never))[0].exercises;
    expect(back.map((e) => [e.muscle, e.secondary])).toEqual([[null, null], ["Petto", []]]);
  });
  it("mentre si scrive un valore non valido conta come vuoto", () => {
    const e = newExercise("load", "Squat", { sets: { sets: "abc", rest: "-5" } });
    expect(draftExercises({ key: "b", title: "", notes: "", exercises: [e] })[0]).toMatchObject({ sets: null, rest_seconds: null });
  });
});
