import { formatPace } from "@/lib/effort";
import { formatNumber } from "@/lib/numbers";
import { formatClock, TESTS, testOf, type TestId } from "@/lib/sportTests";

export type ToolId =
  | "percent" | "powerlifting" | "weightlifting" | "added" | "race" | "run" | "climb" | "swim" | "power" | "hr" | "vo2" | "jump";

/** Ultimo risultato di ogni test, con la data. */
export type Latest = Partial<Record<TestId, { value: number; date: string }>>;
export type Sex = "m" | "f";
export type Context = { tests: TestId[]; latest: Latest; weight: number | null; sex: Sex };

export type ToolResult = {
  title: string;
  /** Cosa manca per calcolarlo. */
  missing?: string;
  head?: string[];
  rows?: string[][];
  note?: string;
  /** Il risultato cambia tra uomini e donne. */
  usesSex?: boolean;
};

const kg = (n: number) => `${formatNumber(n)} kg`;
const plate = (n: number) => Math.round(n / 2.5) * 2.5;
const runPace = (secondsPerKm: number) => formatPace(secondsPerKm, "run");

/** Tempo previsto su un'altra distanza (Riegel). */
export const riegel = (seconds: number, from: number, to: number) => seconds * (to / from) ** 1.06;

const RACES: [TestId, string, number][] = [
  ["run-1500", "1500 m", 1500], ["run-5k", "5 km", 5000], ["run-10k", "10 km", 10000],
  ["run-21k", "Mezza maratona", 21097], ["run-42k", "Maratona", 42195],
];
/** La gara più recente: rappresenta la forma attuale meglio del primato. */
function lastRace({ latest }: Context) {
  const done = RACES.flatMap(([id, label, meters]) => {
    const r = latest[id];
    return r ? [{ label, meters, seconds: r.value, date: r.date }] : [];
  });
  return done.sort((a, b) => b.date.localeCompare(a.date) || b.meters - a.meters)[0];
}

/** Ritmo che si può tenere per un'ora, in secondi al km. */
export const thresholdPace = (seconds: number, meters: number) => 3_600_000 / (meters * (3600 / seconds) ** (1 / 1.06));

/** Punteggio DOTS: confronta totali di persone di peso diverso. */
export function dots(total: number, weight: number, sex: Sex): number {
  const [a, b, c, d, e] = sex === "m"
    ? [-0.000001093, 0.0007391293, -0.1918759221, 24.0900756, -307.75076]
    : [-0.0000010706, 0.0005158568, -0.1126655495, 13.6175032, -57.96288];
  const w = Math.min(Math.max(weight, 40), sex === "m" ? 210 : 150);
  return (500 * total) / (a * w ** 4 + b * w ** 3 + c * w ** 2 + d * w + e);
}

const NO_WEIGHT = "Aggiungi il peso nel check-in per vedere anche il rapporto col peso corporeo.";
const BANDS = [95, 90, 85, 80, 75, 70, 65, 60];

const TOOLS: Record<ToolId, (c: Context) => ToolResult> = {
  percent({ tests, latest, weight }) {
    const title = "Carichi in percentuale";
    const lifts = tests.filter((id) => id.endsWith("-1rm") && !id.includes("added") && latest[id]);
    if (!lifts.length) return { title, missing: "Registra almeno un massimale." };
    const value = (id: TestId) => latest[id]!.value;
    return {
      title,
      head: ["", ...lifts.map((id) => TESTS[id].label.replace(", massimale", ""))],
      rows: [
        ["100%", ...lifts.map((id) => kg(value(id)))],
        ...BANDS.map((p) => [`${p}%`, ...lifts.map((id) => kg(plate((value(id) * p) / 100)))]),
        ...(weight ? [["Per kg di peso", ...lifts.map((id) => `${formatNumber(value(id) / weight, 2)} x`)]] : []),
      ],
      note: `Arrotondati a 2,5 kg.${weight ? "" : ` ${NO_WEIGHT}`}`,
    };
  },

  powerlifting({ latest, weight, sex }) {
    const title = "Totale e punteggio DOTS";
    const lifts = (["squat-1rm", "bench-1rm", "deadlift-1rm"] as const).map((id) => latest[id]?.value);
    if (lifts.some((v) => v === undefined)) return { title, missing: "Servono i massimali di squat, panca e stacco." };
    const total = (lifts as number[]).reduce((a, b) => a + b, 0);
    return {
      title,
      usesSex: !!weight,
      rows: [["Totale", kg(total)], ...(weight ? [["DOTS", formatNumber(dots(total, weight, sex))], ["Peso corporeo usato", kg(weight)]] : [])],
      note: weight ? "Il DOTS confronta atleti di peso diverso." : "Per il DOTS serve il peso: aggiungilo nel check-in.",
    };
  },

  weightlifting({ latest }) {
    const title = "Totale e rapporti tra le alzate";
    const snatch = latest["snatch-1rm"]?.value;
    const jerk = latest["clean-jerk-1rm"]?.value;
    if (!snatch || !jerk) return { title, missing: "Servono i massimali di strappo e slancio." };
    const front = latest["front-squat-1rm"]?.value;
    const ratio = (a: number, b: number) => `${formatNumber((a / b) * 100, 0)}%`;
    return {
      title,
      head: ["", "Tu", "Riferimento"],
      rows: [
        ["Totale", kg(snatch + jerk), ""],
        ["Strappo su slancio", ratio(snatch, jerk), "78-84%"],
        ...(front ? [["Slancio su front squat", ratio(jerk, front), "83-90%"]] : []),
      ],
      note: "Riferimenti indicativi: un rapporto basso fa capire su quale alzata lavorare.",
    };
  },

  added({ tests, latest, weight }) {
    const title = "Zavorra in percentuale";
    const lifts = tests.filter((id) => (id.includes("added") || id === "max-hang") && latest[id]);
    if (!lifts.length) return { title, missing: "Registra un massimale con zavorra o una sospensione." };
    if (!weight) return { title, missing: "Serve il peso corporeo: aggiungilo nel check-in." };
    const load = (id: TestId, p: number) => plate(((latest[id]!.value + weight) * p) / 100 - weight);
    const show = (n: number) => (n === 0 ? "corpo libero" : n < 0 ? `aiuto ${kg(-n)}` : `+${kg(n)}`);
    return {
      title,
      head: ["", ...lifts.map((id) => TESTS[id].label.replace(", massimale", ""))],
      rows: [
        ["Carico totale su peso", ...lifts.map((id) => `${formatNumber(((latest[id]!.value + weight) / weight) * 100, 0)}%`)],
        ...BANDS.map((p) => [`${p}%`, ...lifts.map((id) => show(load(id, p)))]),
      ],
      note: `La percentuale è su peso corporeo (${kg(weight)}) più zavorra. "Aiuto" indica quanto togliere, con elastico o carrucola.`,
    };
  },

  race(c) {
    const title = "Tempi previsti in gara";
    const from = lastRace(c);
    if (!from) return { title, missing: "Registra un tempo su una distanza da 1500 m alla maratona." };
    return {
      title,
      head: ["Distanza", "Tempo", "Ritmo"],
      rows: RACES.filter(([, , m]) => m !== from.meters).map(([, label, m]) => {
        const t = riegel(from.seconds, from.meters, m);
        return [label, formatClock(Math.round(t)), runPace((t * 1000) / m)];
      }),
      note: `Stima dal tuo ultimo tempo: ${from.label} in ${formatClock(from.seconds)}. Più la distanza è lontana, meno è precisa.`,
    };
  },

  run(c) {
    const title = "Ritmi di corsa";
    const from = lastRace(c);
    if (!from) return { title, missing: "Registra un tempo su una distanza da 1500 m alla maratona." };
    const t = thresholdPace(from.seconds, from.meters);
    const between = (slow: number, fast: number) => `${runPace(t * slow)} - ${runPace(t * fast)}`;
    return {
      title,
      head: ["Zona", "Ritmo"],
      rows: [
        ["1. Recupero", `più lento di ${runPace(t * 1.29)}`],
        ["2. Corsa lenta", between(1.29, 1.14)],
        ["3. Corsa media", between(1.13, 1.06)],
        ["4. Soglia", between(1.05, 0.99)],
        ["5. Ripetute", between(0.98, 0.9)],
      ],
      note: `Soglia stimata ${runPace(t)}, da ${from.label} in ${formatClock(from.seconds)}.`,
    };
  },

  climb({ latest }) {
    const title = "Tempi in salita";
    const rate = latest["climb-rate"]?.value;
    if (!rate) return { title, missing: "Registra la velocità in salita." };
    return {
      title,
      head: ["Dislivello", "Ritmo gara breve", "Ritmo da lungo (75%)"],
      rows: [300, 500, 1000, 1500].map((d) => [
        `${d} m`, formatClock(Math.round((d / rate) * 3600)), formatClock(Math.round((d / (rate * 0.75)) * 3600)),
      ]),
      note: "Stima per salite regolari: pendenza, terreno e quota la cambiano molto.",
    };
  },

  swim({ latest }) {
    const title = "Ritmi di nuoto";
    const t200 = latest["swim-200"]?.value;
    const t400 = latest["swim-400"]?.value;
    if (!t200 || !t400) return { title, missing: "Servono i tempi sui 200 m e sui 400 m, meglio se fatti lo stesso giorno." };
    const css = (t400 - t200) / 2; // secondi ogni 100 m
    if (css < t200 / 2) return { title, missing: "I tempi sui 200 m e sui 400 m non sono coerenti: ripeti i due test vicini tra loro." };
    const pace = (s: number) => formatPace(s * 10, "swim");
    return {
      title,
      head: ["Zona", "Ritmo"],
      rows: [
        ["1. Recupero", `più lento di ${pace(css + 12)}`],
        ["2. Resistenza", `${pace(css + 12)} - ${pace(css + 5)}`],
        ["3. Soglia", `${pace(css + 4)} - ${pace(css - 1)}`],
        ["4. Veloce", `più veloce di ${pace(css - 1)}`],
      ],
      note: `Velocità critica (CSS): ${pace(css)}.`,
    };
  },

  power({ latest, weight }) {
    const title = "Zone di potenza";
    const ftp = latest.ftp?.value;
    if (!ftp) return { title, missing: "Registra la tua FTP." };
    const w = (p: number) => Math.round((ftp * p) / 100);
    return {
      title,
      head: ["Zona", "Watt"],
      rows: [
        ["1. Recupero", `fino a ${w(55)}`],
        ["2. Fondo", `${w(56)} - ${w(75)}`],
        ["3. Ritmo", `${w(76)} - ${w(90)}`],
        ["4. Soglia", `${w(91)} - ${w(105)}`],
        ["5. VO2max", `${w(106)} - ${w(120)}`],
        ["6. Anaerobica", `${w(121)} - ${w(150)}`],
        ["7. Sprint", `oltre ${w(150)}`],
        ...(weight ? [["FTP per kg", `${formatNumber(ftp / weight, 2)} W/kg`]] : []),
      ],
      note: weight ? `Peso usato: ${kg(weight)}.` : NO_WEIGHT,
    };
  },

  hr({ latest }) {
    const title = "Zone di frequenza cardiaca";
    const max = latest["hr-max"]?.value;
    if (!max) return { title, missing: "Registra la frequenza massima, misurata in un test o in gara." };
    const rest = latest["hr-rest"]?.value ?? null;
    const at = (p: number) => Math.round(rest === null ? (max * p) / 100 : rest + ((max - rest) * p) / 100);
    return {
      title,
      head: ["Zona", "Battiti al minuto"],
      rows: [["1. Molto leggera", 50], ["2. Leggera", 60], ["3. Moderata", 70], ["4. Intensa", 80], ["5. Massima", 90]].map(([name, p]) => [
        String(name), `${at(Number(p))} - ${at(Number(p) + 10)}`,
      ]),
      note: rest === null
        ? "Calcolate sulla sola frequenza massima. Con la frequenza a riposo sono più precise."
        : "Calcolate sulla riserva cardiaca (massima meno riposo).",
    };
  },

  vo2({ tests, latest }) {
    const title = "VO2max stimato";
    const sources = [
      ["cooper", (d: number) => (d - 504.9) / 44.73],
      ["yoyo-ir1", (d: number) => d * 0.0084 + 36.4],
    ] as const;
    const usable = sources.filter(([id]) => tests.includes(id));
    const rows = usable.flatMap(([id, f]) => {
      const r = latest[id];
      return r ? [[TESTS[id].label, `${formatNumber(f(r.value))} ml/kg/min`]] : [];
    });
    if (!rows.length) return { title, missing: `Registra il test: ${usable.map(([id]) => TESTS[id].label).join(" o ")}.` };
    return { title, rows, note: "Stima da test sul campo, non una misura di laboratorio." };
  },

  jump({ latest, weight }) {
    const title = "Potenza del salto";
    const cmj = latest.cmj?.value;
    if (!cmj) return { title, missing: "Registra il salto verticale (CMJ)." };
    if (!weight) return { title, missing: "Serve il peso corporeo: aggiungilo nel check-in." };
    const watts = 60.7 * cmj + 45.3 * weight - 2055;
    if (watts <= 0) return { title, missing: "Con questi valori la formula non dà un risultato valido." };
    return {
      title,
      rows: [["Potenza di picco", `${formatNumber(watts, 0)} W`], ["Per kg di peso", `${formatNumber(watts / weight)} W/kg`]],
      note: `Formula di Sayers, con peso ${kg(weight)}. Utile per confrontare te stesso nel tempo.`,
    };
  },
};

export const runTool = (id: ToolId, context: Context) => TOOLS[id](context);

/** Test che servono ai calcoli: si prende l'ultimo, non il primato. `results` in ordine di data. */
export function latestOf(results: { test: string; test_date: string; value: number }[]): Latest {
  const out: Latest = {};
  for (const r of results) if (r.test in TESTS && testOf(r.test as TestId)) out[r.test as TestId] = { value: r.value, date: r.test_date };
  return out;
}
