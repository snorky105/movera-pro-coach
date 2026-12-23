import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { PdfBrand, Rgb } from "@/lib/brand";
import { formatDuration } from "@/lib/effort";
import {
  calculateAthleteStats,
  formatDateIt,
  formatNumber,
  toKm,
  type CoachAthlete,
  type CoachDailyLog,
} from "./coachExport";

export const INK: Rgb = [27, 30, 32];
export const MUTED: Rgb = [103, 110, 114];
const LIME: Rgb = [190, 242, 69];
const PURPLE: Rgb = [165, 110, 245];
export const LIGHT: Rgb = [244, 246, 242];
export const BORDER: Rgb = [220, 224, 218];
const WHITE: Rgb = [255, 255, 255];

/** Fascia in alto: con il marchio del professionista, se l'ha scelto, altrimenti quella di Movera. */
export function addHeader(doc: jsPDF, title: string, subtitle: string, brand?: PdfBrand | null, own = "MOVERA / COACH REPORT") {
  const width = doc.internal.pageSize.getWidth();
  doc.setFillColor(...(brand?.color ?? INK));
  doc.rect(0, 0, width, 28, "F");
  if (!brand?.color) {
    doc.setFillColor(...LIME);
    doc.rect(0, 27, width, 1, "F");
  }
  doc.setTextColor(...(brand ? WHITE : LIME));
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text(brand ? (brand.name ?? "") : own, 14, 10);
  doc.setTextColor(...WHITE);
  doc.setFontSize(16);
  doc.text(title, 14, 20);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(subtitle, width - 14, 23, { align: "right" });
  if (brand?.logo) {
    const h = Math.min(11, 40 / brand.logo.ratio);
    const w = h * brand.logo.ratio;
    // Su bianco: il logo può essere di qualsiasi colore.
    doc.setFillColor(...WHITE);
    doc.roundedRect(width - 16 - w, 4, w + 2, h + 2, 1, 1, "F");
    doc.addImage(brand.logo.data, "PNG", width - 15 - w, 5, w, h);
  }
}

export function addFooters(doc: jsPDF, brand?: PdfBrand | null) {
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    const width = doc.internal.pageSize.getWidth();
    const height = doc.internal.pageSize.getHeight();
    doc.setDrawColor(...BORDER);
    doc.line(14, height - 12, width - 14, height - 12);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(brand?.name ? `${brand.name}, con Movera` : "Generato da Movera", 14, height - 7);
    doc.text(`Pagina ${page} di ${pages}`, width - 14, height - 7, { align: "right" });
  }
}

function metricBox(doc: jsPDF, x: number, y: number, width: number, label: string, value: string) {
  doc.setFillColor(...LIGHT);
  doc.setDrawColor(...BORDER);
  doc.roundedRect(x, y, width, 17, 2, 2, "FD");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(...MUTED);
  doc.text(label.toUpperCase(), x + 4, y + 6);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...INK);
  doc.text(value, x + 4, y + 13);
}

function emptyChart(doc: jsPDF, x: number, y: number, width: number, height: number) {
  doc.setFillColor(...LIGHT);
  doc.roundedRect(x, y, width, height, 2, 2, "F");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text("Nessun dato disponibile nel periodo", x + width / 2, y + height / 2, { align: "center" });
}

function chartFrame(doc: jsPDF, title: string, x: number, y: number, width: number, height: number) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...INK);
  doc.text(title, x, y);
  doc.setDrawColor(...BORDER);
  doc.rect(x, y + 4, width, height - 4);
}

function drawWeightChart(
  doc: jsPDF,
  logs: CoachDailyLog[],
  x: number,
  y: number,
  width: number,
  height: number,
) {
  chartFrame(doc, "Andamento peso (kg)", x, y, width, height);
  const points = logs
    .filter((log) => typeof log.weight_kg === "number")
    .sort((a, b) => a.log_date.localeCompare(b.log_date));
  if (!points.length) {
    emptyChart(doc, x, y + 4, width, height - 4);
    return;
  }

  const values = points.map((point) => point.weight_kg as number);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const padding = Math.max(0.5, (rawMax - rawMin) * 0.15);
  const min = rawMin - padding;
  const max = rawMax + padding;
  const left = x + 9;
  const right = x + width - 5;
  const top = y + 12;
  const bottom = y + height - 10;
  const plotWidth = right - left;
  const plotHeight = bottom - top;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6);
  doc.setTextColor(...MUTED);
  [min, max].forEach((value, index) => {
    const lineY = index === 0 ? bottom : top;
    doc.setDrawColor(...BORDER);
    doc.line(left, lineY, right, lineY);
    doc.text(formatNumber(value), x + 2, lineY + 1);
  });

  const coordinates = points.map((point, index) => ({
    x: points.length === 1 ? left + plotWidth / 2 : left + (index / (points.length - 1)) * plotWidth,
    y: bottom - (((point.weight_kg as number) - min) / (max - min)) * plotHeight,
  }));

  doc.setDrawColor(...PURPLE);
  doc.setLineWidth(0.8);
  coordinates.slice(1).forEach((point, index) => {
    const previous = coordinates[index];
    doc.line(previous.x, previous.y, point.x, point.y);
  });
  doc.setLineWidth(0.2); // altrimenti resta spesso per tutto il resto del documento
  doc.setFillColor(...PURPLE);
  coordinates.forEach((point) => doc.circle(point.x, point.y, 1, "F"));

  doc.setTextColor(...MUTED);
  doc.text(formatDateIt(points[0].log_date).slice(0, 5), left, bottom + 6);
  doc.text(formatDateIt(points.at(-1)?.log_date ?? points[0].log_date).slice(0, 5), right, bottom + 6, {
    align: "right",
  });
}

/** Volume per chi lavora con i carichi, chilometri per chi registra solo distanze. */
function drawTrainingChart(
  doc: jsPDF,
  logs: CoachDailyLog[],
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const trained = logs.filter((log) => log.trained).sort((a, b) => a.log_date.localeCompare(b.log_date));
  const byDistance = trained.every((log) => log.volume_kg === null) && trained.some((log) => log.distance_m);
  const points = trained
    .map((log) => ({ log_date: log.log_date, value: byDistance ? toKm(log.distance_m) : log.volume_kg }))
    .filter((point): point is { log_date: string; value: number } => typeof point.value === "number");
  chartFrame(doc, byDistance ? "Distanza percorsa (km)" : "Volume allenamento (kg)", x, y, width, height);
  if (!points.length) {
    emptyChart(doc, x, y + 4, width, height - 4);
    return;
  }

  const values = points.map((point) => point.value);
  const max = Math.max(...values, 1);
  const left = x + 9;
  const right = x + width - 5;
  const top = y + 12;
  const bottom = y + height - 10;
  const plotWidth = right - left;
  const plotHeight = bottom - top;
  const step = plotWidth / points.length;
  const barWidth = Math.max(0.3, step * 0.68);

  doc.setDrawColor(...BORDER);
  doc.line(left, bottom, right, bottom);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6);
  doc.setTextColor(...MUTED);
  doc.text(formatNumber(max, byDistance ? 1 : 0), x + 2, top + 1);
  doc.text("0", x + 5, bottom + 1);

  doc.setFillColor(...LIME);
  points.forEach((point, index) => {
    const barHeight = (point.value / max) * plotHeight;
    doc.rect(left + index * step + (step - barWidth) / 2, bottom - barHeight, barWidth, barHeight, "F");
  });

  doc.setTextColor(...MUTED);
  doc.text(formatDateIt(points[0].log_date).slice(0, 5), left, bottom + 6);
  doc.text(formatDateIt(points.at(-1)?.log_date ?? points[0].log_date).slice(0, 5), right, bottom + 6, {
    align: "right",
  });
}

function dailyRows(logs: CoachDailyLog[]) {
  return [...logs]
    .sort((a, b) => a.log_date.localeCompare(b.log_date))
    .map((log) => [
      formatDateIt(log.log_date),
      log.trained ? "Sì" : "No",
      formatNumber(log.volume_kg, 0) || "-",
      formatNumber(toKm(log.distance_m), 2) || "-",
      log.duration_s ? formatDuration(log.duration_s) : "-",
      formatNumber(log.weight_kg) || "-",
      formatNumber(log.sleep_hours) || "-",
      formatNumber(log.steps, 0) || "-",
      log.session_result || "-",
    ]);
}

export function buildSummaryPdf(
  athletes: CoachAthlete[],
  logs: CoachDailyLog[],
  rangeLabel: string,
  brand?: PdfBrand | null,
) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const generated = new Date().toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" });
  addHeader(doc, "Report statistiche atleti", rangeLabel, brand);

  const totalVolume = logs.reduce(
    (sum, log) => sum + (log.trained && typeof log.volume_kg === "number" ? log.volume_kg : 0),
    0,
  );
  const trainedDays = logs.filter((log) => log.trained).length;
  const sleepValues = logs.map((log) => log.sleep_hours).filter((value): value is number => typeof value === "number");
  const averageSleep = sleepValues.length
    ? sleepValues.reduce((sum, value) => sum + value, 0) / sleepValues.length
    : null;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(`Periodo: ${rangeLabel}`, 14, 39);
  doc.text(`Generato il ${generated}`, 14, 45);

  metricBox(doc, 14, 52, 42, "Atleti", String(athletes.length));
  metricBox(doc, 60, 52, 42, "Allenamenti", String(trainedDays));
  metricBox(doc, 106, 52, 42, "Volume totale", `${formatNumber(totalVolume, 0)} kg`);
  metricBox(doc, 152, 52, 44, "Sonno medio", averageSleep === null ? "-" : `${formatNumber(averageSleep)} h`);

  autoTable(doc, {
    startY: 76,
    head: [["Atleta", "Stato", "Allenamenti", "Volume kg", "Km", "Tempo", "Peso medio", "Ultimo peso", "Sonno h", "Passi medi"]],
    body: athletes.map((athlete) => {
      const stats = calculateAthleteStats(logs.filter((log) => log.athlete_id === athlete.id));
      return [
        athlete.full_name,
        athlete.status,
        String(stats.trainedDays),
        formatNumber(stats.totalVolume, 0),
        formatNumber(toKm(stats.totalDistance), 2) || "-",
        stats.totalDuration ? formatDuration(stats.totalDuration) : "-",
        formatNumber(stats.averageWeight) || "-",
        formatNumber(stats.latestWeight) || "-",
        formatNumber(stats.averageSleep) || "-",
        formatNumber(stats.averageSteps, 0) || "-",
      ];
    }),
    theme: "grid",
    styles: { font: "helvetica", fontSize: 7, cellPadding: 2, textColor: INK, lineColor: BORDER },
    headStyles: { fillColor: INK, textColor: WHITE, fontStyle: "bold" },
    alternateRowStyles: { fillColor: LIGHT },
    margin: { left: 14, right: 14, bottom: 18 },
  });

  athletes.forEach((athlete) => {
    const athleteLogs = logs.filter((log) => log.athlete_id === athlete.id);
    const stats = calculateAthleteStats(athleteLogs);
    doc.addPage();
    addHeader(doc, athlete.full_name, rangeLabel, brand);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    const details = [athlete.goal, athlete.program, athlete.email].filter(Boolean).join("  |  ");
    doc.text(details || "Nessuna informazione aggiuntiva", 14, 38, { maxWidth: 182 });
    if (athlete.notes) doc.text(`Note: ${athlete.notes}`, 14, 44, { maxWidth: 182 });

    const km = toKm(stats.totalDistance);
    const boxes: [string, string][] = [
      ["Giorni allenati", String(stats.trainedDays)],
      ["Volume totale", `${formatNumber(stats.totalVolume, 0)} kg`],
      ["Distanza totale", km === null ? "-" : `${formatNumber(km, 2)} km`],
      ["Tempo registrato", stats.totalDuration ? formatDuration(stats.totalDuration) : "-"],
      ["Peso medio", stats.averageWeight === null ? "-" : `${formatNumber(stats.averageWeight)} kg`],
      ["Variazione peso", stats.weightDelta === null ? "-" : `${stats.weightDelta > 0 ? "+" : ""}${formatNumber(stats.weightDelta)} kg`],
      ["Sonno medio", stats.averageSleep === null ? "-" : `${formatNumber(stats.averageSleep)} h`],
      ["Passi medi", stats.averageSteps === null ? "-" : formatNumber(stats.averageSteps, 0)],
    ];
    boxes.forEach(([label, value], i) => metricBox(doc, 14 + (i % 4) * 46, 51 + Math.floor(i / 4) * 21, 44, label, value));

    drawWeightChart(doc, athleteLogs, 14, 99, 88, 53);
    drawTrainingChart(doc, athleteLogs, 108, 99, 88, 53);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...INK);
    doc.text("Dati giornalieri", 14, 162);
    autoTable(doc, {
      startY: 166,
      head: [["Data", "Allenato", "Volume kg", "Km", "Tempo", "Peso kg", "Sonno h", "Passi", "Risultato sessione"]],
      body: dailyRows(athleteLogs),
      theme: "grid",
      styles: { font: "helvetica", fontSize: 7, cellPadding: 1.8, textColor: INK, lineColor: BORDER },
      headStyles: { fillColor: INK, textColor: WHITE, fontStyle: "bold" },
      alternateRowStyles: { fillColor: LIGHT },
      columnStyles: {
        0: { cellWidth: 20 },
        1: { cellWidth: 16 },
        2: { cellWidth: 20 },
        3: { cellWidth: 15 },
        4: { cellWidth: 17 },
        5: { cellWidth: 18 },
        6: { cellWidth: 17 },
        7: { cellWidth: 19 },
        8: { cellWidth: 40 },
      },
      margin: { left: 14, right: 14, bottom: 18 },
    });
  });

  addFooters(doc, brand);
  return doc.output("blob");
}

export function buildDailyPdf(
  athletes: CoachAthlete[],
  logs: CoachDailyLog[],
  rangeLabel: string,
  brand?: PdfBrand | null,
) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  addHeader(doc, "Registro giornaliero atleti", rangeLabel, brand);
  const athleteById = new Map(athletes.map((athlete) => [athlete.id, athlete]));
  const sortedLogs = [...logs].sort((a, b) => {
    const nameA = athleteById.get(a.athlete_id)?.full_name ?? "";
    const nameB = athleteById.get(b.athlete_id)?.full_name ?? "";
    return nameA.localeCompare(nameB, "it") || a.log_date.localeCompare(b.log_date);
  });

  autoTable(doc, {
    startY: 37,
    head: [["Atleta", "Data", "Allenato", "Volume kg", "Km", "Tempo", "Peso kg", "Sonno h", "Passi", "Risultato sessione"]],
    body: sortedLogs.map((log) => [
      athleteById.get(log.athlete_id)?.full_name ?? "Atleta rimosso",
      formatDateIt(log.log_date),
      log.trained ? "Sì" : "No",
      formatNumber(log.volume_kg, 0) || "-",
      formatNumber(toKm(log.distance_m), 2) || "-",
      log.duration_s ? formatDuration(log.duration_s) : "-",
      formatNumber(log.weight_kg) || "-",
      formatNumber(log.sleep_hours) || "-",
      formatNumber(log.steps, 0) || "-",
      log.session_result || "-",
    ]),
    theme: "grid",
    styles: { font: "helvetica", fontSize: 8, cellPadding: 2, textColor: INK, lineColor: BORDER },
    headStyles: { fillColor: INK, textColor: WHITE, fontStyle: "bold" },
    alternateRowStyles: { fillColor: LIGHT },
    columnStyles: { 0: { cellWidth: 42 }, 9: { cellWidth: 62 } },
    margin: { left: 14, right: 14, bottom: 18 },
  });

  addFooters(doc, brand);
  return doc.output("blob");
}
