import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/query";

export const measurementsKey = (athleteId: string) => ["measurements", athleteId];

// I minimi e massimi sono di buon senso e stanno dentro i vincoli CHECK della tabella.
export const MEASURES = [
  { key: "weight_kg", label: "Peso (kg)", min: 20, max: 500 },
  { key: "body_fat_pct", label: "Massa grassa (%)", min: 1, max: 80 },
  { key: "muscle_mass_kg", label: "Massa muscolare (kg)", min: 1, max: 300 },
  { key: "waist_cm", label: "Vita (cm)", min: 20, max: 300 },
  { key: "hips_cm", label: "Fianchi (cm)", min: 20, max: 300 },
  { key: "chest_cm", label: "Petto (cm)", min: 20, max: 300 },
  { key: "arm_cm", label: "Braccio (cm)", min: 10, max: 150 },
  { key: "thigh_cm", label: "Coscia (cm)", min: 10, max: 200 },
] as const;
export type MeasureKey = (typeof MEASURES)[number]["key"];

export async function fetchMeasurements(athleteId: string) {
  return unwrap(
    await supabase
      .from("body_measurements")
      .select(
        "id, measured_at, weight_kg, body_fat_pct, muscle_mass_kg, chest_cm, waist_cm, hips_cm, arm_cm, thigh_cm, notes, shared, created_by",
      )
      .eq("athlete_id", athleteId)
      .order("measured_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(50),
  );
}
export type Measurement = Awaited<ReturnType<typeof fetchMeasurements>>[number];

export type MeasurementValues = Record<MeasureKey, number | null> & {
  measured_at: string;
  notes: string | null;
  /** Assente quando scrive un professionista: la condivisione la decide l'atleta. */
  shared?: boolean;
};

export async function saveMeasurement(athleteId: string, id: string | undefined, values: MeasurementValues) {
  const table = supabase.from("body_measurements");
  const rows = unwrap(
    id
      ? await table.update(values).eq("id", id).select("id")
      : await table.insert({ ...values, athlete_id: athleteId }).select("id"),
  );
  if (!rows.length) throw new Error("Misura non trovata o non modificabile.");
}

export async function deleteMeasurement(id: string) {
  const rows = unwrap(await supabase.from("body_measurements").delete().eq("id", id).select("id"));
  if (!rows.length) throw new Error("Misura non trovata o non eliminabile.");
}
