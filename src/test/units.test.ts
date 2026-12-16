import { describe, expect, it } from "vitest";
import { buildAlerts } from "@/lib/alerts";
import { mergeDays } from "@/lib/linkedExport";
import { extendSponsorship, filterDirectory, filterOptions, parseSpecialties } from "@/lib/directory";
import { sumMacros } from "@/lib/macros";
import { monthGrid, shiftMonth } from "@/lib/calendar";
import { addDays } from "@/lib/dates";
import { describePace, formatDistance, formatDuration, formatPace, paceToInput, parseDistance, parseDuration, parsePace } from "@/lib/effort";
import { parseNumber, rangeError } from "@/lib/numbers";
import { photoError } from "@/lib/photos";
import { fetchAll } from "@/lib/query";
import { describeSets, lastSession } from "@/lib/setLogs";
import { weeklyChange, weightSeries } from "@/lib/weight";
import { buildBlocks, newBlock, newExercise, toForm, type BlockData, type ExerciseForm } from "@/lib/workoutForm";

const w = (checkin_date: string, weight_kg: number | null) => ({ checkin_date, weight_kg });

describe("peso", () => {
  it("media mobile su 7 giorni di calendario, ignorando i giorni senza pesata", () => {
    const rows = [w("2026-12-01", 80), w("2026-12-03", 82), w("2026-12-04", null), w("2026-12-08", 90)];
    const s = weightSeries(rows, "2026-12-01", "2026-12-08");
    expect(s).toHaveLength(8);
    expect(s[0]).toEqual({ day: "2026-12-01", weight: 80, average: 80 });
    expect(s[1]).toEqual({ day: "2026-12-02", weight: null, average: 80 });
    expect(s[6].average).toBe(81); // 7 dicembre: 1 e 3 ancora nella finestra
    expect(s[7].average).toBe(86); // 8 dicembre: il giorno 1 è uscito
  });
  it("variazione settimanale: media corrente meno precedente, null se ne manca una", () => {
    expect(weeklyChange([w("2026-12-16", 79), w("2026-12-09", 80)], "2026-12-16")).toBe(-1);
    expect(weeklyChange([w("2026-12-16", 79)], "2026-12-16")).toBeNull();
    expect(weeklyChange([], "2026-12-16")).toBeNull();
  });
  it("i giorni non saltano al cambio dell'ora", () => {
    expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
    expect(addDays("2026-03-29", 1)).toBe("2026-03-30");
    expect(addDays("2026-10-25", 1)).toBe("2026-10-26");
  });
});

describe("numeri e file", () => {
  it("accetta la virgola e distingue vuoto da non valido", () => {
    expect(parseNumber(" 72,4 ")).toBe(72.4);
    expect(parseNumber("")).toBeNull();
    expect(rangeError([[parseNumber("abc"), { label: "Peso", min: 20, max: 500 }]])).toMatch("Peso");
    expect(rangeError([[7.5, { label: "Energia", min: 1, max: 10, integer: true }]])).toMatch("intero");
    expect(rangeError([[null, { label: "Peso", min: 20, max: 500 }]])).toBeNull();
  });
  it("rifiuta foto di tipo o dimensione non ammessi", () => {
    expect(photoError({ type: "image/jpeg", size: 1000 })).toBeNull();
    expect(photoError({ type: "image/svg+xml", size: 1000 })).not.toBeNull();
    expect(photoError({ type: "image/png", size: 11 * 1024 * 1024 })).not.toBeNull();
  });
  it("trova l'ultima sessione prima di oggi", () => {
    const log = (log_date: string, set_number: number) => ({
      workout_exercise_id: "e", log_date, set_number, reps: 8, load_kg: 80, distance_m: null, duration_s: null,
    });
    const logs = [log("2026-12-16", 1), log("2026-12-10", 2), log("2026-12-10", 1), log("2026-12-01", 1)];
    expect(lastSession(logs, "e", "2026-12-16").map((l) => [l.log_date, l.set_number])).toEqual([
      ["2026-12-10", 1],
      ["2026-12-10", 2],
    ]);
    expect(lastSession(logs, "altro")).toEqual([]);
  });
});

describe("calendario", () => {
  it("settimane intere dal lunedì alla domenica che coprono il mese", () => {
    const dec = monthGrid("2026-12"); // 1 dicembre 2026: martedì
    expect([dec[0], dec[dec.length - 1], dec.length]).toEqual(["2026-11-30", "2027-01-03", 35]);
    const feb = monthGrid("2027-02"); // lunedì, 28 giorni esatti
    expect([feb[0], feb[feb.length - 1], feb.length]).toEqual(["2027-02-01", "2027-02-28", 28]);
  });
  it("cambia mese anche a cavallo d'anno", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
});

describe("segnalazioni", () => {
  const today = "2026-12-16";
  const ci = (checkin_date: string, over = {}) => ({
    athlete_id: "a", checkin_date, weight_kg: null, sleep_hours: 8, energy_level: 7, soreness_level: 2, ...over,
  });
  const plan = (over = {}) => ({
    id: "p", athlete_id: "a", title: "Forza", status: "active" as const, owner: "professional" as const, start_date: null, end_date: null, ...over,
  });
  const run = (c: ReturnType<typeof ci>[], p: ReturnType<typeof plan>[]) =>
    buildAlerts([{ id: "a", name: "Alice" }], c, p, today, "piano").map((x) => x.message);

  it("nessuna se i dati sono regolari", () => expect(run([ci(today)], [plan()])).toEqual([]));
  it("silenzio da 7 giorni e nessun piano attivo", () => {
    expect(run([ci("2026-12-10")], [plan()])).toEqual([]);
    expect(run([ci("2026-12-09")], [plan({ status: "draft" })])).toEqual([
      "Nessun check-in condiviso negli ultimi 7 giorni", "Nessun piano attivo",
    ]);
  });
  it("valori fuori soglia solo se recenti", () => {
    const bad = { sleep_hours: 4.5, energy_level: 3, soreness_level: 8 };
    expect(run([ci("2026-12-15", bad)], [plan()])).toHaveLength(3);
    expect(run([ci("2026-12-14", bad)], [plan()])).toEqual([]);
  });
  it("variazione di peso e scadenza del piano", () => {
    expect(run([ci(today, { weight_kg: 78 }), ci("2026-12-09", { weight_kg: 80 })], [plan({ end_date: "2026-12-20" })]))
      .toEqual(["Peso -2 kg in una settimana", expect.stringMatching(/^"Forza" scade il/)]);
    expect(run([ci(today)], [plan({ end_date: "2026-12-15" })])[0]).toMatch(/è scaduto/);
  });
});

describe("fetchAll", () => {
  it("continua finché la pagina è piena e propaga gli errori", async () => {
    const all = Array.from({ length: 2001 }, (_, i) => i);
    const rows = await fetchAll(async (a, b) => ({ data: all.slice(a, b + 1), error: null }));
    expect(rows).toEqual(all);
    await expect(fetchAll(async () => ({ data: null, error: new Error("no") as never }))).rejects.toThrow("no");
  });
});

describe("vetrina", () => {
  const p = (role_type: "coach" | "nutrizionista", specialties: string[], works_online: boolean, city: string | null) =>
    ({ role_type, specialties, sports: role_type === "coach" ? ["hyrox"] : [], works_online, city });
  const all = [p("coach", ["Forza"], true, null), p("coach", ["forza ", "Cut"], false, "Roma"), p("nutrizionista", ["Cut"], true, "roma")];
  const none = { role: null, specialty: null, sport: null, online: false, city: null };

  it("i filtri si combinano e ignorano maiuscole e spazi", () => {
    expect(filterDirectory(all, none)).toEqual(all);
    expect(filterDirectory(all, { ...none, specialty: "Forza" })).toEqual([all[0], all[1]]);
    expect(filterDirectory(all, { ...none, city: "Roma" })).toEqual([all[1], all[2]]);
    expect(filterDirectory(all, { ...none, role: "coach", online: true })).toEqual([all[0]]);
    expect(filterDirectory(all, { ...none, sport: "hyrox", online: true })).toEqual([all[0]]);
    expect(filterOptions(all.map((x) => x.city))).toEqual(["Roma"]);
  });
  it("specializzazioni senza vuoti né doppioni", () => {
    expect(parseSpecialties("Forza, forza , ,Cut")).toEqual(["Forza", "Cut"]);
    expect(parseSpecialties("")).toEqual([]);
  });
  it("il rinnovo somma i giorni solo se la sponsorizzazione è ancora attiva", () => {
    const now = Date.parse("2026-12-16T10:00:00Z");
    expect(extendSponsorship({ is_sponsored: true, sponsored_until: "2026-12-20T10:00:00Z" }, now)).toBe("2027-01-19T10:00:00.000Z");
    expect(extendSponsorship({ is_sponsored: true, sponsored_until: "2026-12-01T10:00:00Z" }, now)).toBe("2027-01-15T10:00:00.000Z");
    expect(extendSponsorship({ is_sponsored: false, sponsored_until: null }, now)).toBe("2027-01-15T10:00:00.000Z");
  });
});

describe("report degli atleti collegati", () => {
  it("unisce check-in e serie dello stesso giorno, senza inventare il volume a corpo libero", () => {
    const set = (athlete_id: string, log_date: string, reps: number | null, load_kg: number | null) => ({ athlete_id, log_date, reps, load_kg, distance_m: null, duration_s: null });
    const run = { ...set("b", "2026-12-02", null, null), distance_m: 400, duration_s: 100 };
    const days = mergeDays(
      [{ athlete_id: "a", checkin_date: "2026-12-02", weight_kg: 70, sleep_hours: 8, steps: 5000 }],
      [set("a", "2026-12-02", 5, 100), set("a", "2026-12-02", 5, 80), set("a", "2026-12-01", 10, null), set("b", "2026-12-02", 1, 10), run, run],
    );
    expect(days).toHaveLength(3);
    expect(days[0]).toMatchObject({ athlete_id: "a", log_date: "2026-12-01", trained: true, volume_kg: null, weight_kg: null });
    expect(days[1]).toMatchObject({ athlete_id: "a", trained: true, volume_kg: 900, weight_kg: 70, steps: 5000 });
    expect(days[2]).toMatchObject({ athlete_id: "b", volume_kg: 10, steps: null, distance_m: 800, duration_s: 200 });
  });
});

describe("distanza, durata e ritmo", () => {
  it("durata: minuti, min:sec, ore; rifiuta il resto", () => {
    expect(["", "45", "1:30", "90:00", "1:02:05"].map(parseDuration)).toEqual([null, 2700, 90, 5400, 3725]);
    for (const v of ["1:5", "1:75", "abc", "-3", "1,5"]) expect(parseDuration(v)).toBeNaN();
    expect([90, 3725, 5400].map(formatDuration)).toEqual(["1:30", "1:02:05", "1:30:00"]);
  });
  it("distanza: senza unità vale quella dello sport", () => {
    expect(parseDistance("10", "run")).toBe(10000);
    expect(parseDistance("10", "swim")).toBe(10);
    expect(parseDistance("400 m", "run")).toBe(400);
    expect(parseDistance("42,195KM", "run")).toBe(42195);
    expect(parseDistance("dieci", "run")).toBeNaN();
  });
  it("ciò che si mostra nel campo si rilegge uguale", () => {
    for (const kind of ["run", "bike", "swim", "time"] as const)
      for (const m of [1, 400, 999, 1000, 1500, 42195, 180000]) expect(parseDistance(formatDistance(m, kind), kind)).toBe(m);
    for (const s of [1, 59, 60, 3599, 3600, 36000]) expect(parseDuration(formatDuration(s))).toBe(s);
    for (const [v, kind] of [["4:30", "run"], ["1:45", "swim"], ["32,5", "bike"], ["27,3", "bike"]] as const)
      expect(paceToInput(parsePace(v, kind), kind)).toBe(v);
  });
  it("ritmo nell'unità dello sport", () => {
    expect(formatPace(270, "run")).toBe("4:30/km");
    expect(formatPace(1050, "swim")).toBe("1:45/100 m");
    expect(formatPace(120, "bike")).toBe("30 km/h");
    expect(describePace(5000, 1500, "run")).toBe("5:00/km");
    expect(describePace(5000, null, "run")).toBeNull();
    expect(describePace(5000, 1500, "time")).toBeNull();
    const set = { workout_exercise_id: "e", log_date: "2026-12-01", set_number: 1, reps: null, load_kg: null, distance_m: 5000, duration_s: 1500 };
    expect(describeSets([set], "run")).toBe("5 km in 25:00 (5:00/km)");
    expect(describeSets([{ ...set, distance_m: null, duration_s: null, reps: 5, load_kg: 100 }])).toBe("5 rip. x 100 kg");
  });
});

describe("editor della scheda", () => {
  const build = (e: Partial<ExerciseForm>) =>
    buildBlocks([{ ...newBlock(1), exercises: [{ ...newExercise("run", "Corsa"), ...e }] }]);
  it("salva solo i campi del tipo scelto", () => {
    const { blocks } = build({ distance: "400 m", pace: "4:30", load: "80", reps: "8", sets: "6" });
    expect(blocks).toMatchObject([{ exercises: [{ kind: "run", sets: 6, distance_m: 400, pace_s_km: 270, load_kg: null, reps: null }] }]);
  });
  it("segnala i valori non validi", () => {
    expect(build({ distance: "boh" }).error).toMatch(/distanza/);
    expect(build({ duration: "1:99" }).error).toMatch(/durata/);
    expect(build({ pace: "veloce" }).error).toMatch(/Ritmo/);
    expect(build({ kind: "bike", pace: "0" }).error).toMatch(/Velocità/);
    expect(build({ sets: "0" }).error).toMatch(/ripetute/);
  });
  it("riaprire e salvare senza modifiche non cambia nulla", () => {
    const { blocks } = build({ distance: "1,5 km", duration: "6:45", pace: "4:30", rest: "90", rpe: "7,5", notes: "n" });
    expect(buildBlocks(toForm(blocks as unknown as BlockData[])).blocks).toEqual(blocks);
  });
});

describe("diario alimentare", () => {
  it("somma solo i valori indicati, senza inventare zeri", () => {
    const row = (kcal: number | null, protein_g: number | null) => ({ kcal, protein_g, carbs_g: null, fat_g: null });
    expect(sumMacros([row(500, 20), row(null, 10.5), row(0, null)])).toEqual({ kcal: 500, protein_g: 30.5, carbs_g: null, fat_g: null });
  });
});
