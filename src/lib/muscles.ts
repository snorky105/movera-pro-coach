/** Gli stessi valori ammessi da workout_exercises_muscles_check. */
export const MUSCLES = [
  "Petto", "Schiena", "Spalle", "Bicipiti", "Tricipiti", "Quadricipiti", "Femorali", "Glutei", "Polpacci", "Core",
] as const;
export type Muscle = (typeof MUSCLES)[number];
export const isMuscle = (v: unknown): v is Muscle => (MUSCLES as readonly unknown[]).includes(v);

export type Worked = { primary: Muscle; secondary: Muscle[] };

export const normalizeName = (name: string) =>
  name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\s-]+/g, " ").trim();

// Vince la prima regola: quelle specifiche stanno prima ("leg curl" prima di "curl",
// "rematore su panca" prima di "panca").
const RULES: [RegExp, Muscle, ...Muscle[]][] = [
  [/calf|polpacc/, "Polpacci"],
  [/crunch|plank|russian twist|leg raise|knee raise|addominal|ab wheel|sit ?up|hollow|dead bug|pallof|\bcore\b/, "Core"],
  [/toes to bar|l sit|lanci (dorsali|lateral)/, "Core"],
  [/leg curl|nordic/, "Femorali"],
  [/\bstrappo\b|\bslancio\b|\bgirata\b|tirata di (strappo|girata)|\bclean\b|snatch/, "Quadricipiti", "Glutei", "Schiena"],
  [/thruster|wall ?ball/, "Quadricipiti", "Glutei", "Spalle"],
  [/\bbalzi\b|\bsalt[oi]\b|jump|burpee/, "Quadricipiti", "Glutei", "Polpacci"],
  [/stacc[oh].*(rumen|gambe tese|romanian)|romanian|\brdl\b|good ?morning/, "Femorali", "Glutei", "Schiena"],
  [/swing/, "Glutei", "Femorali"],
  [/stacc[oh]|deadlift/, "Schiena", "Glutei", "Femorali"],
  [/iperestens|hyperextens|back extension/, "Schiena", "Glutei", "Femorali"],
  [/hip thrust|\bglute|\bponte\b|pull ?through/, "Glutei", "Femorali"],
  [/abdu[cz]|slanci/, "Glutei"],
  [/bulgar/, "Glutei", "Quadricipiti"],
  [/affond|lunge|step ?up|split squat/, "Quadricipiti", "Glutei"],
  [/leg extension/, "Quadricipiti"],
  [/squat|leg press|pressa(?!.*spall)|hack/, "Quadricipiti", "Glutei"],
  [/french|push ?down|tricip|skull|board press|(panca|bench).*(strett|close)|close.*bench|estension.*testa/, "Tricipiti"],
  [/curl/, "Bicipiti"],
  [/extrarotazion|extra rotazion/, "Spalle"],
  [/planche|in verticale|sopra la testa con palla/, "Spalle", "Tricipiti"],
  [/front lever|muscle ?up|salita alla fune/, "Schiena", "Bicipiti"],
  [/face ?pull|posterior|rear delt|reverse fl|croci invers/, "Spalle", "Schiena"],
  [/alzat[ae]|lateral raise|front raise|tirat[ae] al mento|upright/, "Spalle"],
  [/military|\blento\b|shoulder press|overhead press|push press|arnold|spall/, "Spalle", "Tricipiti"],
  [/pull ?over|shrug|scrollat/, "Schiena"],
  [/trazion|pull ?up|chin ?up|\blat\b|rematore|pulley|\brows?\b|pull ?down/, "Schiena", "Bicipiti"],
  [/lanci al muro/, "Petto", "Tricipiti"],
  [/croci|pectoral|peck? ?deck?|cross ?over|chest fly/, "Petto"],
  [/\bpanca\b|bench|chest press|spinte|piegament|push ?up|\bdips?\b/, "Petto", "Tricipiti", "Spalle"],
];

/** Muscoli riconosciuti dal nome, o null se l'esercizio non è tra quelli noti. */
export function guessMuscles(name: string): Worked | null {
  const n = normalizeName(name);
  // L'avambraccio non è tra i muscoli contati.
  if (/wrist|polso|avambracc/.test(n)) return null;
  const rule = RULES.find(([re]) => re.test(n));
  return rule ? { primary: rule[1], secondary: rule.slice(2) as Muscle[] } : null;
}

type WithMuscles = { exercise_name: string; muscle?: string | null; secondary_muscles?: string[] | null };

/** La scelta del coach, se c'è, altrimenti il riconoscimento dal nome. */
export function musclesOf(e: WithMuscles): Worked | null {
  if (!isMuscle(e.muscle)) return guessMuscles(e.exercise_name);
  const primary = e.muscle;
  return { primary, secondary: (e.secondary_muscles ?? []).filter(isMuscle).filter((m) => m !== primary) };
}
