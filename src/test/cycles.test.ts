import { describe, expect, it } from "vitest";
import { brandTheme, contrastOnWhite, readable, toRgb } from "@/lib/brand";
import {
  buildCycle, copyCycle, currentCycle, cycleForm, lastDay, newCycle, PHASES, planAt, presetWeeks, scaleSets, weekAt, weeksOf,
  type Macrocycle, type Phase,
} from "@/lib/cycles";
import { volumeOf } from "@/lib/training";
import { againstTarget, cleanRules, DEFAULT_RULES, rulesText } from "@/lib/volumeRules";

const cycle: Macrocycle = {
  id: "c1", title: "Massa", goal: null, start_date: "2027-01-04",
  mesocycles: [
    { id: "m1", title: "Accumulo", phase: "accumulo", plan_id: "p1", note: null, weeks: [{ volume: 80, rpe: 7 }, { volume: 120, rpe: null }] },
    { id: "m2", title: "Scarico", phase: "scarico", plan_id: null, note: null, weeks: [{ volume: 50, rpe: 6 }] },
  ],
};

describe("settimane del macrociclo", () => {
  it("vanno in fila di lunedì in lunedì", () => {
    expect(weeksOf(cycle).map((w) => [w.monday, w.number, w.inMeso, w.meso.id])).toEqual([
      ["2027-01-04", 1, 1, "m1"], ["2027-01-11", 2, 2, "m1"], ["2027-01-18", 3, 1, "m2"],
    ]);
    expect(lastDay(cycle)).toBe("2027-01-24");
  });
  it("trova la settimana di un giorno, domenica compresa", () => {
    expect(weekAt([cycle], "2027-01-17")).toMatchObject({ number: 2, volume: 120 });
    expect(weekAt([cycle], "2027-01-25")).toBeUndefined();
    expect(weekAt([cycle], "2027-01-03")).toBeUndefined();
  });
  it("mostra prima quello in corso, poi il prossimo, poi l'ultimo", () => {
    const next = { ...cycle, id: "c2", start_date: "2027-03-01" };
    expect(currentCycle([next, cycle], "2027-01-12")?.id).toBe("c1");
    expect(currentCycle([next, cycle], "2027-02-10")?.id).toBe("c2");
    expect(currentCycle([next, cycle], "2027-06-10")?.id).toBe("c2");
  });
});

describe("serie della settimana", () => {
  const ex = { kind: "load" as const, rpe: 8 };
  const plan = { id: "p1", blocks: [{ exercises: [{ ...ex, sets: 4 }, { ...ex, sets: 1 }, { ...ex, sets: null }, { kind: "time" as const, sets: 6, rpe: 5 }] }] };
  it("arrotonda e non scende mai sotto una serie", () => {
    expect([scaleSets(3, 50), scaleSets(1, 10), scaleSets(4, 120), scaleSets(null, 50)]).toEqual([2, 1, 5, null]);
  });
  it("cambia solo la scheda collegata, e l'RPE solo sui pesi", () => {
    const week = weekAt([cycle], "2027-01-04")!;
    expect(planAt(plan, week).blocks[0].exercises).toEqual([
      { kind: "load", sets: 3, rpe: 7 }, { kind: "load", sets: 1, rpe: 7 }, { kind: "load", sets: null, rpe: 7 }, { kind: "time", sets: 5, rpe: 5 },
    ]);
    expect(planAt({ ...plan, id: "altra" }, week).blocks[0].exercises[0].sets).toBe(4);
    expect(planAt(plan, weekAt([cycle], "2027-01-11")).blocks[0].exercises[0]).toMatchObject({ sets: 5, rpe: 8 });
  });
});

describe("modulo del macrociclo", () => {
  const form = () => ({ ...newCycle("2027-01-06"), title: "Massa" });
  it("la proposta iniziale è valida e parte di lunedì", () => {
    expect(buildCycle(form()).cycle).toMatchObject({ title: "Massa", start_date: "2027-01-04", goal: null });
  });
  it("ogni fase propone valori ammessi, con qualsiasi durata", () => {
    for (const phase of Object.keys(PHASES) as Phase[])
      for (let n = 1; n <= 16; n++)
        for (const w of presetWeeks(phase, n)) {
          expect(w.volume >= 10 && w.volume <= 200).toBe(true);
          expect(w.rpe === null || (w.rpe >= 1 && w.rpe <= 10)).toBe(true);
        }
    expect(presetWeeks("accumulo", 3)).toEqual([{ volume: 80, rpe: 7 }, { volume: 100, rpe: 8 }, { volume: 120, rpe: 9 }]);
  });
  it("dice dov'è l'errore", () => {
    expect(buildCycle({ ...form(), title: " " }).error).toMatch(/titolo/);
    const f = form();
    f.mesocycles[0].weeks[1] = { volume: "300", rpe: "" };
    expect(buildCycle(f).error).toBe("Accumulo, settimana 2: il volume va dal 10 al 200%.");
    f.mesocycles[0].weeks[1] = { volume: "100", rpe: "abc" };
    expect(buildCycle(f).error).toMatch(/RPE/);
    f.mesocycles[0].weeks[1] = { volume: "", rpe: "8,5" };
    expect(buildCycle(f).error).toMatch(/volume/);
  });
  it("non lascia sovrapporre due macrocicli, ma accetta quello subito dopo", () => {
    expect(buildCycle({ ...form(), start_date: "2027-01-20" }, [cycle]).error).toMatch(/Si sovrappone a "Massa"/);
    expect(buildCycle(copyCycle(cycle), [cycle]).cycle?.start_date).toBe("2027-01-25");
  });
  it("aprire e salvare non cambia nulla", () => {
    const { id: _id, ...rest } = cycle;
    expect(buildCycle(cycleForm(cycle)).cycle).toEqual(rest);
  });
});

describe("conteggio delle serie", () => {
  const bench = [{ exercise_name: "Panca piana", kind: "load" as const, sets: 4 }];
  it("segue le regole del coach", () => {
    expect(volumeOf(bench).sets).toEqual({ Petto: 4, Tricipiti: 2, Spalle: 2 });
    expect(volumeOf(bench, { ...DEFAULT_RULES, secondary: 0 }).sets).toEqual({ Petto: 4 });
    expect(volumeOf(bench, { ...DEFAULT_RULES, secondary: 1 }).sets).toEqual({ Petto: 4, Tricipiti: 4, Spalle: 4 });
    expect(volumeOf(bench, { ...DEFAULT_RULES, muscles: { Spalle: 0.25, Petto: 0 } }).sets).toEqual({ Petto: 4, Tricipiti: 2, Spalle: 1 });
  });
  it("le spiega in parole", () => {
    expect(rulesText(DEFAULT_RULES)).toBe("I muscoli secondari contano mezza serie.");
    expect(rulesText({ ...DEFAULT_RULES, secondary: 0.3, muscles: { Spalle: 0.1, Petto: 0.3 } })).toBe("I muscoli secondari contano il 30% di una serie, tranne Spalle (10%).");
  });
  it("scarta ciò che nel database non ha la forma giusta", () => {
    expect(cleanRules({ secondary: 0.5, muscles: { Petto: 2, Boh: 1, Core: 0 }, targets: { Petto: [10, 20], Core: 3 } })).toEqual({
      secondary: 0.5, muscles: { Core: 0 }, targets: { Petto: [10, 20] },
    });
  });
  it("confronta con l'obiettivo, estremi compresi", () => {
    expect([9, 10, 20, 21].map((n) => againstTarget(n, [10, 20]))).toEqual(["sotto", "dentro", "dentro", "sopra"]);
    expect(againstTarget(5)).toBeNull();
  });
});

describe("colore del professionista", () => {
  it("resta leggibile sotto il testo bianco, con qualsiasi colore", () => {
    for (const hex of ["#ffffff", "#ffff00", "#00ff00", "#ff0000", "#0b5b4a", "#000000", "#ffc0cb"])
      expect(contrastOnWhite(readable(hex))).toBeGreaterThanOrEqual(5.5);
  });
  it("un colore già scuro non cambia", () => {
    expect(readable("#0b5b4a")).toEqual(toRgb("#0b5b4a"));
  });
  it("diventa variabili di tema valide", () => {
    for (const hex of ["#d61f1f", "#808080", "#ffffff"])
      for (const value of Object.values(brandTheme(hex))) expect(value).toMatch(/^\d+ \d+% [\d.]+%$/);
    expect(brandTheme("#d61f1f")["--primary"]).toMatch(/^0 /);
  });
});
