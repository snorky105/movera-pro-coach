import { describe, expect, it } from "vitest";
import { newDay, newMeal, type PlanItem } from "@/lib/nutrition";
import { buildNutritionPdf, buildWorkoutPdf, latin, mealRows, workoutRows } from "@/lib/planPdf";
import type { BlockData } from "@/lib/workoutForm";

const ex = (over: object = {}) => ({
  id: "e", position: 0, exercise_name: "Panca piana", kind: "load", sets: 4, reps: "8", load_kg: 42.5, distance_m: null, duration_s: null, rest: null, rest_seconds: 90,
  rpe: 8, techniques: ["Drop set"], technique_note: "Scapole addotte", continues: false, video_url: null, video_path: null, notes: null, muscle: null, secondary_muscles: null, ...over,
}) as unknown as BlockData["exercises"][number];
const item = (name: string, grams: number, over: Partial<PlanItem> = {}): PlanItem => ({
  id: name, food_id: null, recipe_id: null, name, category: null, swap_group: null, grams, portion_label: null, per_100: { kcal: 100 }, ingredients: null,
  swap_basis: null, free_swap: false, notes: null, swaps: [], ...over,
});
const plan = { title: "Forza 💪", description: "Riga\nRiga", start_date: "2026-12-01", end_date: null };
const info = { athlete: "Giulia", brand: { name: "Officina", color: [194, 65, 12] as [number, number, number], logo: null } };

describe("PDF di schede e piani", () => {
  it("tiene gli accenti e toglie ciò che il carattere non sa scrivere", () => {
    expect(latin("Più “forza” – 60′ ≥ 3 💪")).toBe("Più \"forza\" - 60' >= 3 ");
    expect(latin("Š")).toBe("S");
  });
  it("una riga per esercizio; i gruppi di serie condividono il nome", () => {
    const rows = workoutRows([ex(), ex({ exercise_name: "Squat" }), ex({ exercise_name: "Squat", continues: true, sets: 2, load_kg: null, rpe: null })]);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual([{ content: "Panca piana", rowSpan: 1 }, "4 x 8", "42,5 kg, RPE 8", "90s", "Drop set\nScapole addotte", ""]);
    expect((rows[1] as { rowSpan: number }[])[0].rowSpan).toBe(2);
    expect(rows[2]).toHaveLength(5);
  });
  it("pasti con sostituzioni, ricette in proporzione e alternative", () => {
    const recipe = item("Riso e pollo", 200, { ingredients: [{ food_id: null, name: "Riso", category: null, grams: 100, per_100: {} }, { food_id: null, name: "Pollo", category: null, grams: 300, per_100: {} }] });
    const lunch = {
      ...newMeal("Pranzo", "lunch"), time_of_day: "13:00:00", items: [item("Pane", 80, { swaps: [item("Riso", 60)] }), recipe],
      alternatives: [{ ...newMeal("Panino", "lunch"), items: [item("Pane", 100)] }],
    };
    const rows = mealRows([lunch, newMeal("Cena", "dinner")]) as [string, string, string][];
    expect(rows).toHaveLength(2);
    expect(rows[0][0]).toBe("Pranzo\n13:00");
    expect(rows[0][1]).toBe("- Pane, 80 g oppure Riso, 60 g\n- Riso e pollo, 200 g\nIngredienti: Riso 50 g, Pollo 150 g");
    expect(rows[0][2]).toBe("280 kcal");
    expect(rows[1][0]).toMatchObject({ content: "In alternativa: Panino\nPranzo" });
  });
  it("crea file validi, anche senza marchio o senza contenuto", () => {
    const blocks = [{ title: "A", notes: null, exercises: Array.from({ length: 40 }, () => ex()) }, { title: "B", notes: null, exercises: [] }] as unknown as BlockData[];
    for (const blob of [buildWorkoutPdf({ ...plan, blocks }, info), buildWorkoutPdf({ ...plan, blocks: [] }, { athlete: "", brand: null }), buildNutritionPdf(plan, [newDay()], info)]) {
      expect(blob.type).toBe("application/pdf");
      expect(blob.size).toBeGreaterThan(1000);
    }
  });
});
