import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { addDays } from "@/lib/dates";
import type { ExerciseKind } from "@/lib/effort";
import { parseNumber, toInput } from "@/lib/numbers";
import { unwrap } from "@/lib/query";
import { mondayOf } from "@/lib/training";

/** Gli stessi valori ammessi da valid_mesocycles() nel database. */
export const PHASES = {
  accumulo: { label: "Accumulo", hint: "Il volume sale di settimana in settimana.", volume: [80, 120], rpe: [7, 9], bar: "bg-primary" },
  intensificazione: { label: "Intensificazione", hint: "Meno serie, più pesanti.", volume: [90, 75], rpe: [8, 9.5], bar: "bg-lane-yellow" },
  picco: { label: "Picco", hint: "Poche serie, vicine al massimo.", volume: [70, 50], rpe: [9, 10], bar: "bg-lane-pink" },
  mantenimento: { label: "Mantenimento", hint: "Il volume che basta a non perdere.", volume: [70, 70], rpe: [8, 8], bar: "bg-lane-sky" },
  scarico: { label: "Scarico", hint: "Metà delle serie, per recuperare.", volume: [50, 50], rpe: [6, 6], bar: "bg-muted-foreground" },
  libero: { label: "Libero", hint: "La scheda com'è scritta.", volume: [100, 100], rpe: null, bar: "bg-primary/60" },
} as const satisfies Record<string, { label: string; hint: string; volume: readonly [number, number]; rpe: readonly [number, number] | null; bar: string }>;
export type Phase = keyof typeof PHASES;

/** `volume` è la percentuale delle serie scritte nella scheda; `rpe` sostituisce quello della scheda. */
export type Week = { volume: number; rpe: number | null };
export type Mesocycle = { id: string; title: string; phase: Phase; plan_id: string | null; note: string | null; weeks: Week[] };
export type Macrocycle = { id: string; title: string; goal: string | null; start_date: string; mesocycles: Mesocycle[] };

export const cyclesKey = (athleteId?: string) => ["macrocycles", athleteId];

export async function fetchCycles(athleteId: string): Promise<Macrocycle[]> {
  const rows = unwrap(
    await supabase
      .from("macrocycles")
      .select("id, title, goal, start_date, mesocycles")
      .eq("athlete_id", athleteId)
      .order("start_date", { ascending: false }),
  );
  return rows.map((r) => ({ ...r, mesocycles: r.mesocycles as unknown as Mesocycle[] }));
}

export async function saveCycle(athleteId: string, id: string | undefined, cycle: Omit<Macrocycle, "id">) {
  const values = { ...cycle, mesocycles: cycle.mesocycles as unknown as Json };
  const rows = unwrap(
    id
      ? await supabase.from("macrocycles").update(values).eq("id", id).select("id")
      : await supabase.from("macrocycles").insert({ ...values, athlete_id: athleteId }).select("id"),
  );
  // L'RLS non dà errore su righe non modificabili: ne aggiorna zero.
  if (!rows.length) throw new Error("Macrociclo non trovato o non modificabile.");
}

export async function deleteCycle(id: string) {
  const rows = unwrap(await supabase.from("macrocycles").delete().eq("id", id).select("id"));
  if (!rows.length) throw new Error("Macrociclo non trovato o non modificabile.");
}

/* ---------- Settimane ---------- */

export type CycleWeek = Week & { monday: string; /** Da 1, nel macrociclo. */ number: number; /** Da 1, nel mesociclo. */ inMeso: number; meso: Mesocycle };

export function weeksOf(cycle: Pick<Macrocycle, "start_date" | "mesocycles">): CycleWeek[] {
  const start = mondayOf(cycle.start_date);
  let n = 0;
  return cycle.mesocycles.flatMap((meso) =>
    meso.weeks.map((w, i) => ({ ...w, meso, inMeso: i + 1, number: n + 1, monday: addDays(start, 7 * n++) })),
  );
}
export const lastDay = (cycle: Pick<Macrocycle, "start_date" | "mesocycles">) => addDays(weeksOf(cycle).at(-1)!.monday, 6);

/** La settimana programmata che contiene un giorno. */
export function weekAt(cycles: Macrocycle[], day: string): (CycleWeek & { cycle: Macrocycle }) | undefined {
  const monday = mondayOf(day);
  for (const cycle of cycles) {
    const week = weeksOf(cycle).find((w) => w.monday === monday);
    if (week) return { ...week, cycle };
  }
}

/** Il macrociclo da mostrare per primo: quello in corso, poi il prossimo, poi l'ultimo finito. */
export function currentCycle(cycles: Macrocycle[], today: string): Macrocycle | undefined {
  const byStart = [...cycles].sort((a, b) => a.start_date.localeCompare(b.start_date));
  return weekAt(cycles, today)?.cycle ?? byStart.find((c) => c.start_date > today) ?? byStart.at(-1);
}

/** Le serie di una settimana: arrotondate, mai meno di una. */
export const scaleSets = (sets: number | null, volume: number) => (sets === null ? null : Math.max(1, Math.round((sets * volume) / 100)));

type Scalable = { kind: ExerciseKind; sets: number | null; rpe: number | null };
/** I giorni di una scheda come vanno fatti in una settimana del mesociclo. */
export const atWeek = <E extends Scalable, B extends { exercises: E[] }>(blocks: B[], week: Week): B[] =>
  blocks.map((b) => ({
    ...b,
    exercises: b.exercises.map((e) => ({
      ...e,
      sets: scaleSets(e.sets, week.volume),
      rpe: e.kind === "load" ? week.rpe ?? e.rpe : e.rpe,
    })),
  }));

/** La scheda di questa settimana, se il mesociclo in corso la usa; altrimenti com'è scritta. */
export function planAt<E extends Scalable, B extends { exercises: E[] }, P extends { id: string; blocks: B[] }>(plan: P, week?: CycleWeek): P {
  return week?.meso.plan_id === plan.id ? { ...plan, blocks: atWeek<E, B>(plan.blocks, week) } : plan;
}

/* ---------- Modulo ---------- */

const between = ([a, b]: readonly [number, number], i: number, n: number, step: number) =>
  Math.round((n === 1 ? (a + b) / 2 : a + ((b - a) * i) / (n - 1)) / step) * step;

/** Proposta di partenza per una fase: il coach la corregge. */
export const presetWeeks = (phase: Phase, n: number): Week[] =>
  Array.from({ length: n }, (_, i) => {
    const { volume, rpe } = PHASES[phase];
    return { volume: between(volume, i, n, 5), rpe: rpe && between(rpe, i, n, 0.5) };
  });

export type WeekForm = { volume: string; rpe: string };
export type MesoForm = Omit<Mesocycle, "weeks" | "note" | "plan_id"> & { note: string; plan_id: string; weeks: WeekForm[] };
export type CycleForm = { title: string; goal: string; start_date: string; mesocycles: MesoForm[] };

export const weekForms = (weeks: Week[]): WeekForm[] => weeks.map((w) => ({ volume: toInput(w.volume), rpe: toInput(w.rpe) }));
export const newMeso = (phase: Phase, n: number, plan_id = ""): MesoForm => ({
  id: crypto.randomUUID(), title: PHASES[phase].label, phase, plan_id, note: "", weeks: weekForms(presetWeeks(phase, n)),
});

export const cycleForm = (cycle: Omit<Macrocycle, "id">): CycleForm => ({
  title: cycle.title,
  goal: cycle.goal ?? "",
  start_date: cycle.start_date,
  mesocycles: cycle.mesocycles.map((m) => ({ ...m, note: m.note ?? "", plan_id: m.plan_id ?? "", weeks: weekForms(m.weeks) })),
});
export const newCycle = (start_date: string, plan_id = ""): CycleForm => ({
  title: "",
  goal: "",
  start_date,
  mesocycles: [newMeso("accumulo", 4, plan_id), newMeso("intensificazione", 3, plan_id), newMeso("scarico", 1, plan_id)],
});

/** Copia da far partire dopo la fine dell'originale. */
export const copyCycle = (cycle: Macrocycle): CycleForm => {
  const form = cycleForm(cycle);
  return {
    ...form,
    title: `${cycle.title.slice(0, 112)} (copia)`,
    start_date: addDays(lastDay(cycle), 1),
    mesocycles: form.mesocycles.map((m) => ({ ...m, id: crypto.randomUUID() })),
  };
};

export const MAX_WEEKS = 16;
export const MAX_MESO = 24;

/** Valida il modulo e lo converte. L'inizio diventa sempre un lunedì. */
export function buildCycle(form: CycleForm, others: Macrocycle[] = []): { error: string; cycle?: never } | { error?: never; cycle: Omit<Macrocycle, "id"> } {
  if (!form.title.trim()) return { error: "Dai un titolo al macrociclo." };
  if (!form.start_date) return { error: "Scegli la settimana di inizio." };
  if (!form.mesocycles.length) return { error: "Aggiungi almeno un mesociclo." };
  for (const [i, m] of form.mesocycles.entries()) {
    const name = m.title.trim();
    if (!name) return { error: `Il mesociclo ${i + 1} non ha un nome.` };
    for (const [n, w] of m.weeks.entries()) {
      const volume = parseNumber(w.volume);
      const rpe = parseNumber(w.rpe);
      if (volume === null || !(volume >= 10 && volume <= 200)) return { error: `${name}, settimana ${n + 1}: il volume va dal 10 al 200%.` };
      if (rpe !== null && !(rpe >= 1 && rpe <= 10)) return { error: `${name}, settimana ${n + 1}: l'RPE va da 1 a 10.` };
    }
  }
  const cycle = {
    title: form.title.trim(),
    goal: form.goal.trim() || null,
    start_date: mondayOf(form.start_date),
    mesocycles: form.mesocycles.map((m) => ({
      ...m,
      title: m.title.trim(),
      note: m.note.trim() || null,
      plan_id: m.plan_id || null,
      weeks: m.weeks.map((w) => ({ volume: parseNumber(w.volume)!, rpe: parseNumber(w.rpe) })),
    })),
  };
  const clash = others.find((o) => mondayOf(o.start_date) <= lastDay(cycle) && lastDay(o) >= cycle.start_date);
  // Due programmi nella stessa settimana darebbero all'atleta due volumi diversi.
  return clash ? { error: `Si sovrappone a "${clash.title}": cambia l'inizio o la durata.` } : { cycle };
}
