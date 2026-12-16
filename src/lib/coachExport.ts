export type CoachAthlete = {
  id: string;
  full_name: string;
  email: string | null;
  goal: string | null;
  program: string | null;
  status: string;
  notes: string | null;
};

export type CoachDailyLog = {
  athlete_id: string;
  log_date: string;
  trained: boolean;
  volume_kg: number | null;
  /** Solo dagli allenamenti registrati dagli atleti collegati. */
  distance_m?: number | null;
  duration_s?: number | null;
  session_result: string | null;
  sleep_hours: number | null;
  steps: number | null;
  weight_kg: number | null;
};

export type ExportRange = "7" | "30" | "90" | "365" | "all";

export type AthleteStats = {
  loggedDays: number;
  trainedDays: number;
  totalVolume: number;
  totalDistance: number;
  totalDuration: number;
  averageWeight: number | null;
  latestWeight: number | null;
  weightDelta: number | null;
  averageSleep: number | null;
  averageSteps: number | null;
};

function numericValues(logs: CoachDailyLog[], key: "weight_kg" | "sleep_hours" | "steps") {
  return logs
    .map((log) => log[key])
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
}

function average(values: number[]) {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function calculateAthleteStats(logs: CoachDailyLog[]): AthleteStats {
  const sorted = [...logs].sort((a, b) => a.log_date.localeCompare(b.log_date));
  const weights = sorted.filter(
    (log): log is CoachDailyLog & { weight_kg: number } =>
      typeof log.weight_kg === "number" && Number.isFinite(log.weight_kg),
  );
  const firstWeight = weights[0]?.weight_kg ?? null;
  const latestWeight = weights.at(-1)?.weight_kg ?? null;

  return {
    loggedDays: logs.length,
    trainedDays: logs.filter((log) => log.trained).length,
    totalVolume: logs.reduce(
      (sum, log) => sum + (log.trained && typeof log.volume_kg === "number" ? log.volume_kg : 0),
      0,
    ),
    totalDistance: logs.reduce((sum, log) => sum + (log.distance_m ?? 0), 0),
    totalDuration: logs.reduce((sum, log) => sum + (log.duration_s ?? 0), 0),
    averageWeight: average(numericValues(logs, "weight_kg")),
    latestWeight,
    weightDelta: firstWeight !== null && latestWeight !== null ? latestWeight - firstWeight : null,
    averageSleep: average(numericValues(logs, "sleep_hours")),
    averageSteps: average(numericValues(logs, "steps")),
  };
}

/** Metri in km e secondi in minuti; null se non c'è nulla da riportare. */
export const toKm = (meters?: number | null) => (meters ? Math.round(meters / 10) / 100 : null);
export const toMinutes = (seconds?: number | null) => (seconds ? Math.round(seconds / 6) / 10 : null);

export function toLocalIsoDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getExportDateRange(range: ExportRange, endDate = new Date()) {
  const end = toLocalIsoDate(endDate);
  if (range === "all") return { start: null, end: null };

  const startDate = new Date(endDate);
  startDate.setDate(startDate.getDate() - (Number(range) - 1));
  return { start: toLocalIsoDate(startDate), end };
}

export function formatDateIt(isoDate: string) {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

export function formatNumber(value: number | null, maximumFractionDigits = 1) {
  if (value === null || !Number.isFinite(value)) return "";
  return value.toLocaleString("it-IT", { maximumFractionDigits });
}

type CsvValue = string | number | boolean | null | undefined;

function csvCell(value: CsvValue) {
  let text = "";
  if (typeof value === "number" && Number.isFinite(value)) {
    text = String(value).replace(".", ",");
  } else if (value !== null && value !== undefined) {
    text = String(value);
  }
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(rows: CsvValue[][]) {
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(";")).join("\r\n")}`;
}

export function buildSummaryCsv(athletes: CoachAthlete[], logs: CoachDailyLog[]) {
  const rows: CsvValue[][] = [[
    "Nome atleta",
    "Email",
    "Stato",
    "Obiettivo",
    "Programma",
    "Giorni con dati",
    "Giorni allenati",
    "Volume totale (kg)",
    "Distanza totale (km)",
    "Tempo registrato (min)",
    "Peso medio (kg)",
    "Ultimo peso (kg)",
    "Variazione peso (kg)",
    "Sonno medio (h)",
    "Passi medi",
    "Note",
  ]];

  athletes.forEach((athlete) => {
    const stats = calculateAthleteStats(logs.filter((log) => log.athlete_id === athlete.id));
    rows.push([
      athlete.full_name,
      athlete.email,
      athlete.status,
      athlete.goal,
      athlete.program,
      stats.loggedDays,
      stats.trainedDays,
      stats.totalVolume,
      toKm(stats.totalDistance),
      toMinutes(stats.totalDuration),
      stats.averageWeight,
      stats.latestWeight,
      stats.weightDelta,
      stats.averageSleep,
      stats.averageSteps,
      athlete.notes,
    ]);
  });

  return toCsv(rows);
}

export function buildDailyCsv(athletes: CoachAthlete[], logs: CoachDailyLog[]) {
  const athleteById = new Map(athletes.map((athlete) => [athlete.id, athlete]));
  const rows: CsvValue[][] = [[
    "Nome atleta",
    "Email",
    "Data",
    "Allenato",
    "Volume (kg)",
    "Distanza (km)",
    "Tempo (min)",
    "Peso (kg)",
    "Sonno (h)",
    "Passi",
    "Risultato sessione",
  ]];

  [...logs]
    .sort((a, b) => {
      const nameA = athleteById.get(a.athlete_id)?.full_name ?? "";
      const nameB = athleteById.get(b.athlete_id)?.full_name ?? "";
      return nameA.localeCompare(nameB, "it") || a.log_date.localeCompare(b.log_date);
    })
    .forEach((log) => {
      const athlete = athleteById.get(log.athlete_id);
      rows.push([
        athlete?.full_name ?? "Atleta rimosso",
        athlete?.email,
        formatDateIt(log.log_date),
        log.trained ? "Sì" : "No",
        log.volume_kg,
        toKm(log.distance_m),
        toMinutes(log.duration_s),
        log.weight_kg,
        log.sleep_hours,
        log.steps,
        log.session_result,
      ]);
    });

  return toCsv(rows);
}

export function safeFilePart(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "atleta";
}
