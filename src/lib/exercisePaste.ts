import { normalizeName } from "@/lib/muscles";
import { parseNumber } from "@/lib/numbers";
import { exerciseFrom, type Option } from "@/lib/exerciseSearch";
import type { ExerciseForm } from "@/lib/workoutForm";

type Context = Parameters<typeof exerciseFrom>[1] & { index: Option[]; withLoad: boolean };

const SETS = /(?:^|\s)(\d{1,2})\s*[x×*]\s*(\d+:\d{2}|max|\d+(?:\s*[-–/+]\s*\d+)*)\s*(km|m|metri|sec|secondi|s|min|minuti|"|''|')?(?![\wà-ù])/i;
const REST = /(?:^|[\s,;])(?:rec(?:upero)?|rest|pausa)\.?\s*:?\s*(\d[\d:.,'"\s–-]*(?:secondi|sec|s|minuti|min|m)?(?![a-zà-ù]))/i;
const RPE = /(?:^|[\s,;])@?rpe\s*:?\s*(\d+(?:[.,]\d+)?)/i;
const LOAD = /(?:^|[\s,;@])(\d+(?:[.,]\d+)?)\s*kg\b/i;
const DISTANCE = /(?:^|\s)(\d+(?:[.,]\d+)?)\s*(km|m|metri)(?![\wà-ù'])/i;

/**
 * Una riga per esercizio: "Panca piana 4 x 8-10 rec 90s RPE 8". Ciò che non si capisce finisce
 * nelle note, così nulla di quanto incollato va perso.
 */
export function parseExercises(text: string, { index, withLoad, ...context }: Context): ExerciseForm[] {
  return text.split(/\r?\n/).flatMap((raw) => {
    let line = ` ${raw.replace(/\t/g, " ").replace(/^\s*(?:[-*•–]|\d{1,2}\s*[.)])\s*/, "").trim()}`;
    if (!/[a-zà-ù]/i.test(line)) return [];
    let nameEnd = line.length;
    const take = (re: RegExp) => {
      const m = re.exec(line);
      if (!m) return null;
      nameEnd = Math.min(nameEnd, m.index);
      // Stessa lunghezza: le posizioni degli altri pezzi non cambiano.
      line = line.slice(0, m.index) + " ".repeat(m[0].length) + line.slice(m.index + m[0].length);
      return m;
    };
    const rest = take(REST);
    const rpe = take(RPE);
    const load = take(LOAD);
    const sets = take(SETS);
    const distance = sets ? null : take(DISTANCE);

    const name = line.slice(0, nameEnd).replace(/[\s,;:–-]+$/, "").trim();
    if (!name) return [];
    const known = index.find((o) => o.key === normalizeName(name));
    const e = exerciseFrom(known ?? { name }, context);
    const [group] = e.groups;
    const values = { ...group };
    const timed = (over: { distance?: string; duration?: string }) => {
      // I valori proposti per la forza non valgono per una corsa.
      if (e.kind !== "time") Object.assign(values, { reps: "", rest: "" });
      e.kind = "time";
      Object.assign(values, { distance: "", duration: "", ...over });
    };
    if (sets) {
      values.sets = sets[1];
      const unit = sets[3]?.toLowerCase() ?? "";
      const amount = sets[2].replace(/\s+/g, "").replace("–", "-");
      const single = /^\d+$/.test(amount);
      if (single && /^(m|metri|km)$/.test(unit)) {
        timed({ distance: `${amount} ${unit === "km" ? "km" : "m"}` });
      } else if (amount.includes(":") || (single && /^(min|minuti|')$/.test(unit))) {
        timed({ duration: amount.includes(":") ? amount : `${amount}:00` });
      } else if (e.kind === "time" && single && unit) {
        const s = Number(amount);
        values.duration = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      } else {
        e.kind = "load";
        values.reps = unit ? `${amount} sec` : amount;
      }
    } else if (distance) {
      timed({ distance: `${distance[1]} ${distance[2].toLowerCase() === "km" ? "km" : "m"}` });
      values.sets = "1";
    }
    if (rest) values.rest = rest[1].trim();
    if (rpe) values.rpe = String(parseNumber(rpe[1]));
    const loadText = load?.[1].replace(",", ".") ?? "";
    if (withLoad && loadText) values.load = loadText;
    const left = line.slice(nameEnd).replace(/\s+/g, " ").replace(/^[\s,;:.–-]+|[\s,;:–-]+$/g, "");
    // Il carico lo sceglie l'atleta: quello incollato dal coach resta come indicazione.
    const notes = [!withLoad && loadText && `${load![1]} kg`, left].filter(Boolean).join(", ");
    // Con valori scritti nel testo non valgono più i gruppi dell'ultima volta.
    const written = sets || distance || rest || rpe || load;
    return [{ ...e, fresh: !written, notes, groups: written ? [values] : e.groups }];
  });
}
