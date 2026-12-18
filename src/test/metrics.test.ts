import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import type { CheckIn } from "@/lib/checkins";
import { summarize } from "@/lib/metrics";

const row = (checkin_date: string, over: Partial<CheckIn> = {}): CheckIn => ({
  checkin_date, weight_kg: null, sleep_hours: null, sleep_quality: null, energy_level: null, soreness_level: null,
  steps: null, resting_hr: null, hrv_ms: null, shared: true, ...over,
});
const find = (rows: CheckIn[], key: string) => summarize(rows, "2026-12-18").find((m) => m.key === key);

describe("riepilogo delle metriche", () => {
  it("ultimo valore registrato e differenza tra le medie di due settimane", () => {
    const rows = [row("2026-12-18", { steps: 9000 }), row("2026-12-17", { weight_kg: 80 }), row("2026-12-12", { weight_kg: 81 }), row("2026-12-11", { weight_kg: 82 }), row("2026-12-05", { weight_kg: 82 })];
    expect(find(rows, "weight_kg")).toMatchObject({ latest: { day: "2026-12-17", value: 80 }, change: -1.5 });
    expect(find(rows, "weight_kg")!.points.map((p) => p.day)).toEqual(["2026-12-05", "2026-12-11", "2026-12-12", "2026-12-17"]);
    expect(find(rows, "steps")).toMatchObject({ latest: { value: 9000 }, change: null });
  });
  it("peso, passi e sonno ci sono sempre; le altre solo se registrate", () => {
    expect(summarize([], "2026-12-18").map((m) => m.key)).toEqual(["weight_kg", "steps", "sleep_hours"]);
    expect(summarize([row("2026-12-18", { hrv_ms: 60 })], "2026-12-18").map((m) => m.key)).toContain("hrv_ms");
  });
  it("uno zero è un valore; le date future no", () => {
    expect(find([row("2026-12-18", { steps: 0 }), row("2026-12-19", { steps: 5 })], "steps")!.latest).toEqual({ day: "2026-12-18", value: 0 });
  });
});
