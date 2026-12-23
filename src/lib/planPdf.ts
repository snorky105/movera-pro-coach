import jsPDF from "jspdf";
import autoTable, { type RowInput } from "jspdf-autotable";
import type { PdfBrand } from "@/lib/brand";
import { addFooters, addHeader, BORDER, INK, LIGHT, MUTED } from "@/lib/coachExportPdf";
import { formatDate } from "@/lib/dates";
import { groupExercises } from "@/lib/exerciseGroups";
import { macroText, nutrientText } from "@/lib/macros";
import { formatNumber } from "@/lib/numbers";
import { dayTotals, isEmptyMeal, mealTotals, totalGrams, whenText, type PlanDay, type PlanItem, type PlanMeal } from "@/lib/nutrition";
import { MEAL_LABELS } from "@/lib/plans";
import { setsText } from "@/lib/prescription";
import { restLabel } from "@/lib/restText";
import { formatGrams } from "@/lib/shoppingList";
import { formatMinutes, sessionMinutes } from "@/lib/training";
import type { BlockData } from "@/lib/workoutForm";

/** I caratteri di jsPDF sono solo quelli occidentali: il resto si traduce o si toglie, altrimenti esce illeggibile. */
export const latin = (text: string) =>
  text
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/•/g, "-")
    .replace(/…/g, "...")
    .replace(/→/g, "->")
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=")
    .replace(/€/g, "euro")
    .replace(/[^\n\x20-\xff]/gu, (c) => c.normalize("NFKD").replace(/[^\x20-\xff]/g, ""));

export type PdfPlan = { title: string; description: string | null; start_date: string | null; end_date: string | null };
export type PdfInfo = {
  /** Nome dell'atleta. */
  athlete: string;
  brand: PdfBrand | null;
  /** Es. la settimana del programma a cui sono adattate le serie. */
  note?: string | null;
};

const LEFT = 14;
const WIDTH = 182;
const BOTTOM = 18;

function start(kind: string, plan: PdfPlan, { athlete, brand, note }: PdfInfo) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  addHeader(doc, kind, latin(athlete), brand && { ...brand, name: brand.name && latin(brand.name) }, "MOVERA");
  let y = 40;
  const write = (text: string, size: number, bold = false, color = INK) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const step = size * 0.45;
    for (const line of doc.splitTextToSize(latin(text), WIDTH) as string[]) {
      if (y > 297 - BOTTOM) {
        doc.addPage();
        y = 20;
      }
      doc.text(line, LEFT, y);
      y += step;
    }
  };
  const dates = [plan.start_date && `dal ${formatDate(plan.start_date)}`, plan.end_date && `al ${formatDate(plan.end_date)}`].filter(Boolean).join(" ");
  write(plan.title, 15, true);
  if (dates) write(`Valido ${dates}`, 9, false, MUTED);
  if (note) write(note, 9, true);
  if (plan.description) {
    y += 1;
    write(plan.description, 9);
  }

  const section = (title: string, details: (string | null | false)[]) => {
    y += 6;
    // Un titolo non resta da solo in fondo alla pagina.
    if (y > 297 - BOTTOM - 38) {
      doc.addPage();
      y = 20;
    }
    write(title, 12, true);
    for (const d of details) if (d) write(d, 9, false, MUTED);
  };
  const table = (head: string[], body: RowInput[], widths: Record<number, number>, bold: number) => {
    autoTable(doc, {
      startY: y - 1,
      head: [head],
      body,
      theme: "grid",
      rowPageBreak: "avoid",
      styles: { font: "helvetica", fontSize: 9, cellPadding: 2, textColor: INK, lineColor: BORDER, lineWidth: 0.2, valign: "top" },
      headStyles: { fillColor: brand?.color ?? INK, textColor: [255, 255, 255], fontStyle: "bold", fontSize: 8 },
      columnStyles: Object.fromEntries(head.map((_, i) => [i, { ...(widths[i] && { cellWidth: widths[i] }), ...(i === bold && { fontStyle: "bold" as const }) }])),
      margin: { left: LEFT, right: LEFT, top: 16, bottom: BOTTOM },
    });
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
  };
  const finish = (): Blob => {
    addFooters(doc, brand && { ...brand, name: brand.name && latin(brand.name) });
    return doc.output("blob");
  };
  return { write, section, table, finish };
}

/** Una riga per esercizio, o per gruppo di serie, con lo spazio per scrivere a mano i carichi usati. */
export function workoutRows(exercises: BlockData["exercises"]): RowInput[] {
  return groupExercises(exercises).flatMap((group) =>
    group.map((e, i): RowInput => {
      const cells = [
        latin(setsText(e)) || "-",
        [e.load_kg !== null && `${formatNumber(e.load_kg, 2)} kg`, e.rpe !== null && `RPE ${formatNumber(e.rpe)}`].filter(Boolean).join(", ") || "-",
        latin(restLabel(e) ?? "-"),
        latin([e.techniques?.join(", "), e.technique_note, e.notes].filter(Boolean).join("\n")),
        "",
      ];
      return i ? cells : [{ content: latin(e.exercise_name), rowSpan: group.length }, ...cells];
    }),
  );
}

export function buildWorkoutPdf(plan: PdfPlan & { blocks: BlockData[] }, info: PdfInfo): Blob {
  const pdf = start("Scheda di allenamento", plan, info);
  for (const b of plan.blocks) {
    const minutes = sessionMinutes(b.exercises);
    pdf.section(b.title, [minutes !== null && `Circa ${formatMinutes(minutes)}`, b.notes]);
    if (b.exercises.length)
      pdf.table(["Esercizio", "Serie", "Carico", "Recupero", "Note", "I miei carichi"], workoutRows(b.exercises), { 0: 42, 1: 22, 2: 31, 3: 19, 5: 30 }, 0);
    else pdf.write("Nessun esercizio.", 9, false, MUTED);
  }
  return pdf.finish();
}

const amount = (i: PlanItem) => `${i.name}, ${i.portion_label ? `${i.portion_label} (${formatNumber(i.grams)} g)` : `${formatNumber(i.grams)} g`}`;

function mealText(meal: PlanMeal): string {
  const lines: (string | null | false)[] = [meal.is_flexible && "Pasto libero: scegli tu gli alimenti, restando su questi valori."];
  if (!meal.is_flexible)
    for (const i of meal.items) {
      lines.push(`- ${[i, ...i.swaps].map(amount).join(" oppure ")}`);
      if (i.ingredients) {
        const share = i.grams / (totalGrams(i.ingredients) || 1);
        lines.push(`Ingredienti: ${i.ingredients.map((x) => `${x.name} ${formatGrams(x.grams * share)}`).join(", ")}`);
      }
      if (i.notes) lines.push(i.notes);
    }
  return latin([...lines, meal.description, meal.notes].filter(Boolean).join("\n"));
}

export function mealRows(meals: PlanMeal[]): RowInput[] {
  const row = (m: PlanMeal, alternative: boolean): RowInput => {
    const type = MEAL_LABELS[m.meal_type];
    const cells = [
      latin([alternative ? `In alternativa: ${m.name}` : m.name, type !== m.name && type, m.time_of_day?.slice(0, 5)].filter(Boolean).join("\n")),
      mealText(m),
      nutrientText(mealTotals(m).values).replace(/, /g, "\n"),
    ];
    return alternative ? cells.map((content) => ({ content, styles: { fillColor: LIGHT } })) : cells;
  };
  return meals.filter((m) => !isEmptyMeal(m)).flatMap((m) => [row(m, false), ...m.alternatives.filter((a) => !isEmptyMeal(a)).map((a) => row(a, true))]);
}

export function buildNutritionPdf(plan: PdfPlan, days: PlanDay[], info: PdfInfo): Blob {
  const pdf = start("Piano alimentare", plan, info);
  for (const d of days) {
    const total = nutrientText(dayTotals(d).values);
    const target = macroText({ ...d, kcal: d.kcal_target });
    const when = whenText(d);
    pdf.section(d.name.trim() || "Giornata senza nome", [
      when !== d.name.trim().toLowerCase() && when[0].toUpperCase() + when.slice(1),
      total && `Totale: ${total}`,
      target && `Obiettivo: ${target}`,
    ]);
    const rows = mealRows(d.meals);
    if (rows.length) pdf.table(["Pasto", "Cosa mangiare", "Valori"], rows, { 0: 38, 2: 28 }, 0);
    else pdf.write("Nessun pasto inserito.", 9, false, MUTED);
  }
  return pdf.finish();
}
