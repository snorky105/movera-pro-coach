import { describe, expect, it } from "vitest";
import { phaseAt, totalSeconds } from "@/lib/interval";
import { guessMuscles } from "@/lib/muscles";
import { weeklyDistance, weeklyLoad, type SportSession } from "@/lib/sportData";
import { CONFIGURED_SPORTS, sportConfig, sportDrills } from "@/lib/sports";
import { bestOf, formatClock, formatTest, GRADES, parseClock, readTest, TESTS, type TestId } from "@/lib/sportTests";
import { dots, latestOf, riegel, runTool, thresholdPace, type Context, type Latest } from "@/lib/zones";
import { buildBlocks, newExercise } from "@/lib/workoutForm";

const result = (test: string, value: number, test_date = "2026-12-01") => ({ test, value, test_date });
const context = (latest: Record<string, number>, over: Partial<Context> = {}): Context => ({
  tests: Object.keys(latest) as TestId[], latest: latestOf(Object.entries(latest).map(([t, v]) => result(t, v))) as Latest, weight: 80, sex: "m", ...over,
});

describe("configurazione degli sport", () => {
  it("copre tutti gli sport del catalogo nel database", () => {
    const files = import.meta.glob<string>("/supabase/migrations/*_multisport.sql", { query: "?raw", import: "default", eager: true });
    const sql = Object.values(files)[0].replace(/\r\n/g, "\n");
    const list = sql.slice(sql.indexOf("insert into public.sports (id, name) values\n  ('bodybuilding'"), sql.indexOf("on conflict do nothing"));
    const ids = [...list.matchAll(/\('([a-z-]+)', '/g)].map((m) => m[1]);
    expect(ids).toHaveLength(24);
    expect([...CONFIGURED_SPORTS].sort()).toEqual(ids.sort());
  });

  it.each(CONFIGURED_SPORTS)("%s: test, timer ed esercizi validi", (sport) => {
    const { tests, timers, drills } = sportConfig(sport);
    expect(tests.length).toBeGreaterThan(2);
    expect(new Set(tests).size).toBe(tests.length);
    expect(timers.length).toBeGreaterThan(0);
    expect(drills.length).toBeGreaterThan(4);
    const exercises = sportDrills(sport).map((d) => (newExercise(d.preset!.kind, d.name, { sets: d.preset!.sets })));
    expect(buildBlocks([{ key: "b", title: "A", notes: "", exercises }]).error).toBeUndefined();
    // Gli esercizi di forza devono contare nelle serie per muscolo.
    expect(exercises.filter((e) => e.kind === "load" && !guessMuscles(e.exercise_name)).map((e) => e.exercise_name)).toEqual([]);
  });

  it("i calcoli chiedono solo test che lo sport propone", () => {
    for (const sport of CONFIGURED_SPORTS) {
      const { tests, tools } = sportConfig(sport);
      const latest = latestOf(tests.map((t) => result(t, (TESTS[t].min + TESTS[t].max) / 2)));
      // Tempi coerenti tra loro.
      for (const [t, v] of [["swim-200", 180], ["swim-400", 380], ["run-5k", 1500], ["run-10k", 3100], ["cmj", 40]] as const) if (latest[t]) latest[t] = { value: v, date: "2026-12-01" };
      for (const tool of tools) {
        const out = runTool(tool, { tests, latest, weight: 70, sex: "f" });
        expect(out.missing, `${sport}, ${tool}`).toBeUndefined();
        expect(out.rows!.flat().join(" ")).not.toMatch(/NaN|Infinity|undefined/);
      }
      for (const tool of tools) expect(runTool(tool, { tests, latest: {}, weight: null, sex: "m" }).missing, `${sport}, ${tool}`).toBeTruthy();
    }
  });
});

describe("tempi e risultati", () => {
  it("legge e riscrive i tempi", () => {
    expect(["11,42", "1:35", "1:05,3", "1:02:05", ""].map(parseClock)).toEqual([11.42, 95, 65.3, 3725, null]);
    expect(["1:75", "abc", "1:2:3:4", "-5"].every((v) => Number.isNaN(parseClock(v)))).toBe(true);
    expect([11.42, 95, 65.3, 3725].map(formatClock)).toEqual(["11,42 s", "1:35", "1:05,30", "1:02:05"]);
  });
  it("rifiuta valori impossibili: 25 per i 5 km sono secondi, non minuti", () => {
    expect(readTest("run-5k", "25").error).toMatch(/tra 12:00 e 1:15:00/);
    expect(readTest("run-5k", "25:00")).toEqual({ value: 1500 });
    expect(readTest("sit-reach", "-5")).toEqual({ value: -5 });
    expect(readTest("cmj", "").error).toBeTruthy();
  });
  it("il primato dipende dal test", () => {
    const all = [result("run-5k", 1500, "2026-01-01"), result("run-5k", 1400, "2026-02-01"), result("run-5k", 1450, "2026-03-01"), result("cmj", 40), result("cmj", 45), result("hr-rest", 60), result("hr-rest", 52), result("hr-rest", 55)];
    expect([bestOf(all, "run-5k")?.value, bestOf(all, "cmj")?.value, bestOf(all, "hr-rest")?.value, bestOf(all, "ftp")]).toEqual([1400, 45, 55, undefined]);
  });
  it("gradi francesi", () => {
    expect([GRADES[0], formatTest("lead-grade", 7), GRADES[GRADES.length - 1]]).toEqual(["4a", "6a", "9c"]);
  });
});

describe("calcoli", () => {
  it("formule note", () => {
    expect(riegel(1200, 5000, 10000)).toBeCloseTo(2502, 0);
    expect(thresholdPace(3600, 15000)).toBeCloseTo(240);
    // Coefficienti e limiti di peso uguali a quelli di OpenPowerlifting.
    expect(dots(600, 90, "m")).toBeCloseTo(387.96, 1);
    expect(dots(600, 300, "m")).toBe(dots(600, 210, "m"));
    expect(dots(400, 60, "f")).toBeGreaterThan(dots(400, 60, "m"));
  });
  it("zone dai test", () => {
    expect(runTool("power", context({ ftp: 200 })).rows![1]).toEqual(["2. Fondo", "112 - 150"]);
    expect(runTool("hr", context({ "hr-max": 190, "hr-rest": 50 })).rows![0]).toEqual(["1. Molto leggera", "120 - 134"]);
    expect(runTool("hr", context({ "hr-max": 190 })).rows![4][1]).toBe("171 - 190");
    expect(runTool("swim", context({ "swim-200": 180, "swim-400": 380 })).note).toContain("1:40/100 m");
    expect(runTool("swim", context({ "swim-200": 200, "swim-400": 380 })).missing).toMatch(/coerenti/);
    expect(runTool("percent", context({ "squat-1rm": 140 })).rows!.find(([p]) => p === "80%")).toEqual(["80%", "112,5 kg"]);
    const added = runTool("added", context({ "pull-up-added-1rm": 20 })).rows!;
    expect(runTool("added", context({ "pull-up-added-1rm": 20 })).rows!.flat()).toContain("corpo libero"); // 80%
    expect([added[0][1], added.find(([p]) => p === "90%")![1], added.find(([p]) => p === "70%")![1]]).toEqual(["125%", "+10 kg", "aiuto 10 kg"]);
  });
  it("usa la gara più recente, non la migliore", () => {
    const latest = latestOf([result("run-10k", 2700, "2026-01-01"), result("run-5k", 1500, "2026-06-01")]);
    expect(runTool("race", { tests: [], latest, weight: null, sex: "m" }).note).toContain("5 km in 25:00");
  });
});

describe("sedute", () => {
  const s = (over: Partial<SportSession>): SportSession => ({
    id: "x", sport: "tennis", session_date: "2026-12-15", is_match: false, duration_min: 60, rpe: 5, distance_m: null, notes: null, ...over,
  });
  it("carico per settimana, anche per quelle vuote", () => {
    const weeks = weeklyLoad([s({}), s({ session_date: "2026-12-20", rpe: 8 }), s({ session_date: "2026-12-07" }), s({ session_date: "2025-01-01" })], "2026-12-17");
    expect(weeks).toHaveLength(8);
    expect(weeks.slice(-3).map((w) => [w.load, w.minutes])).toEqual([[0, 0], [300, 60], [780, 120]]);
  });
  it("la stessa corsa nella scheda e nelle sedute si conta una volta", () => {
    const sessions = [s({ sport: "running", distance_m: 10000 }), s({ sport: "trail-running", distance_m: 5000, session_date: "2026-12-16" }), s({ sport: "triathlon", distance_m: 51500 })];
    const log = (log_date: string, distance_m: number, sport: string | null) => ({ log_date, distance_m, exercise: { block: { plan: { sport } } } });
    const logs = [log("2026-12-15", 9000, "running"), log("2026-12-17", 400, "running"), log("2026-12-17", 400, "running"), log("2026-12-17", 1500, "swimming"), log("2026-12-10", 9000, "running"), log("2026-12-17", 50, null)];
    expect(weeklyDistance(sessions, logs, "2026-12-14")).toEqual({ run: 15800, bike: 0, swim: 1500 });
  });
});

describe("timer a intervalli", () => {
  const i = { label: "", work: 20, rest: 10, rounds: 3 };
  it("passa da una fase all'altra senza recupero finale", () => {
    expect(totalSeconds(i)).toBe(80);
    expect([0, 10, 30, 40, 89, 90].map((t) => phaseAt(i, t))).toEqual([
      { name: "prepare", round: 1, left: 10 }, { name: "work", round: 1, left: 20 }, { name: "rest", round: 1, left: 10 },
      { name: "work", round: 2, left: 20 }, { name: "work", round: 3, left: 1 }, { name: "done", round: 3, left: 0 },
    ]);
    expect(phaseAt({ ...i, rest: 0 }, 30)).toEqual({ name: "work", round: 2, left: 20 });
  });
});
