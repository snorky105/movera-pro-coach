import { describe, expect, it } from "vitest";
import {
  buildDailyCsv,
  buildSummaryCsv,
  calculateAthleteStats,
  getExportDateRange,
  type CoachAthlete,
  type CoachDailyLog,
} from "./coachExport";

const athlete: CoachAthlete = {
  id: "a1",
  full_name: "Lorenzo; Ricci",
  email: "lorenzo@example.com",
  goal: "Ipertrofia",
  program: "Upper/Lower",
  status: "Attivo",
  notes: 'Controllo "settimanale"',
};

const logs: CoachDailyLog[] = [
  {
    athlete_id: "a1",
    log_date: "2026-12-14",
    trained: true,
    volume_kg: 1000,
    session_result: "Ottima; sessione",
    sleep_hours: 7,
    steps: 8000,
    weight_kg: 80,
  },
  {
    athlete_id: "a1",
    log_date: "2026-12-15",
    trained: false,
    volume_kg: 500,
    session_result: null,
    sleep_hours: null,
    steps: 10000,
    weight_kg: 79.5,
  },
  {
    athlete_id: "a1",
    log_date: "2026-12-16",
    trained: true,
    volume_kg: 1200,
    session_result: null,
    sleep_hours: 9,
    steps: null,
    weight_kg: null,
  },
];

describe("export coach", () => {
  it("calcola volume e medie ignorando i valori mancanti e il volume dei giorni non allenati", () => {
    expect(calculateAthleteStats(logs)).toEqual({
      loggedDays: 3,
      trainedDays: 2,
      totalVolume: 2200,
      totalDistance: 0,
      totalDuration: 0,
      averageWeight: 79.75,
      latestWeight: 79.5,
      weightDelta: -0.5,
      averageSleep: 8,
      averageSteps: 9000,
    });
  });

  it("esporta il riepilogo CSV con separatore italiano, virgole decimali e celle protette", () => {
    const csv = buildSummaryCsv([athlete], logs);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Lorenzo; Ricci";"lorenzo@example.com"');
    expect(csv).toContain('"3";"2";"2200";"";"";"79,75";"79,5";"-0,5";"8";"9000"');
    expect(csv).toContain('"Controllo ""settimanale"""');
  });

  it("esporta ogni giornata con esito sessione e valori vuoti quando mancano", () => {
    const csv = buildDailyCsv([athlete], logs);
    const lines = csv.split("\r\n");
    expect(lines).toHaveLength(4);
    expect(lines[1]).toContain('"14/12/2026";"Sì";"1000";"";"";"80";"7";"8000";"Ottima; sessione"');
    expect(lines[2]).toContain('"15/12/2026";"No";"500";"";"";"79,5";"";"10000";""');
    expect(lines[3]).toContain('"16/12/2026";"Sì";"1200";"";"";"";"9";"";""');
  });

  it("riporta distanza e tempo in km e minuti", () => {
    const run = { ...logs[2], volume_kg: null, distance_m: 10400, duration_s: 3150 };
    expect(calculateAthleteStats([run, run])).toMatchObject({ totalDistance: 20800, totalDuration: 6300 });
    expect(buildSummaryCsv([athlete], [run, run])).toContain('"2";"2";"0";"20,8";"105"');
    expect(buildDailyCsv([athlete], [run])).toContain('"Sì";"";"10,4";"52,5"');
  });

  it("considera sette giorni incluso quello finale senza errori di fuso orario", () => {
    expect(getExportDateRange("7", new Date(2026, 11, 16, 23, 30))).toEqual({
      start: "2026-12-10",
      end: "2026-12-16",
    });
    expect(getExportDateRange("all", new Date(2026, 11, 16))).toEqual({ start: null, end: null });
  });
});
