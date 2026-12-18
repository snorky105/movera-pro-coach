import type { Nutrients } from "@/lib/nutrition";
import { formatNumber, parseNumber, rangeError, toInput } from "@/lib/numbers";

export type Macros = {
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
};
export type MacroForm = Record<keyof Macros, string>;

export const MACROS: [keyof Macros, string][] = [
  ["kcal", "Calorie"],
  ["protein_g", "Proteine (g)"],
  ["carbs_g", "Carboidrati (g)"],
  ["fat_g", "Grassi (g)"],
];

export const macroForm = (kcal?: number | null, m?: Omit<Macros, "kcal">): MacroForm => ({
  kcal: toInput(kcal),
  protein_g: toInput(m?.protein_g),
  carbs_g: toInput(m?.carbs_g),
  fat_g: toInput(m?.fat_g),
});

export function parseMacros(form: MacroForm, label: string) {
  const values: Macros = {
    kcal: parseNumber(form.kcal),
    protein_g: parseNumber(form.protein_g),
    carbs_g: parseNumber(form.carbs_g),
    fat_g: parseNumber(form.fat_g),
  };
  const error = rangeError(
    MACROS.map(([k, name]) => [
      values[k],
      { label: `${label}, ${name.toLowerCase()}`, min: 0, max: k === "kcal" ? 20000 : 5000, integer: k === "kcal" },
    ]),
  );
  return { values, error };
}

/** Es. "700 kcal, P 40 g, C 90 g, G 15 g", senza i valori mancanti. */
export const macroText = (m: Macros) =>
  [
    m.kcal !== null && `${formatNumber(m.kcal)} kcal`,
    m.protein_g !== null && `P ${formatNumber(m.protein_g)} g`,
    m.carbs_g !== null && `C ${formatNumber(m.carbs_g)} g`,
    m.fat_g !== null && `G ${formatNumber(m.fat_g)} g`,
  ]
    .filter(Boolean)
    .join(", ");

/** Come macroText, arrotondando i totali calcolati. */
export const nutrientText = (n: Nutrients) => {
  const round = (v: number | undefined, digits = 0) => (v === undefined ? null : Math.round(v * 10 ** digits) / 10 ** digits);
  return macroText({ kcal: round(n.kcal), protein_g: round(n.protein_g, 1), carbs_g: round(n.carbs_g, 1), fat_g: round(n.fat_g, 1) });
};

/** Somma i valori presenti; null se nessuna voce lo riporta, per non mostrare uno zero inventato. */
export function sumMacros(rows: Macros[]): Macros {
  const sum = (k: keyof Macros) =>
    rows.reduce<number | null>((total, r) => (r[k] === null ? total : (total ?? 0) + r[k]), null);
  return { kcal: sum("kcal"), protein_g: sum("protein_g"), carbs_g: sum("carbs_g"), fat_g: sum("fat_g") };
}
