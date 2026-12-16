import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import { parseNumber, rangeError } from "@/lib/numbers";
import { photoError } from "@/lib/photos";
import { lastSession } from "@/lib/setLogs";
import { weeklyChange, weightSeries } from "@/lib/weight";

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
      workout_exercise_id: "e", log_date, set_number, reps: 8, load_kg: 80,
    });
    const logs = [log("2026-12-16", 1), log("2026-12-10", 2), log("2026-12-10", 1), log("2026-12-01", 1)];
    expect(lastSession(logs, "e", "2026-12-16").map((l) => [l.log_date, l.set_number])).toEqual([
      ["2026-12-10", 1],
      ["2026-12-10", 2],
    ]);
    expect(lastSession(logs, "altro")).toEqual([]);
  });
});
