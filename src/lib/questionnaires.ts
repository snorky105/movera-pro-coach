import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import type { AssignmentType } from "@/lib/assignments";
import { formatDate } from "@/lib/dates";
import { formatNumber, parseNumber } from "@/lib/numbers";
import { unwrap } from "@/lib/query";

/** Stessi tipi e limiti di valid_questions e check_answers nel database. */
export const KINDS = {
  section: "Titolo di sezione",
  text: "Risposta breve",
  long: "Risposta lunga",
  yesno: "Sì o no",
  choice: "Una scelta",
  multi: "Più scelte",
  number: "Numero",
  scale: "Scala da 1 a 10",
  date: "Data",
} as const;
export type Kind = keyof typeof KINDS;
export type Question = {
  id: string;
  kind: Kind;
  label: string;
  help: string | null;
  required: boolean;
  options: string[];
  unit: string | null;
  /** Solo per "sì o no": cosa chiedere a chi risponde sì. */
  detail: string | null;
};
export type QuestionnaireContent = { title: string; intro: string | null; questions: Question[] };

type YesNo = { yes: boolean; detail?: string };
export type Answer = string | number | string[] | YesNo;
export type Answers = Record<string, Answer>;

export const MAX_QUESTIONS = 100;
export const hasOptions = (kind: Kind) => kind === "choice" || kind === "multi";
export const questionCount = (questions: Question[]) => questions.filter((q) => q.kind !== "section").length;

export const newQuestion = (kind: Kind, patch: Partial<Question> = {}): Question => ({
  id: crypto.randomUUID(), kind, label: "", help: null, required: false, options: [], unit: null, detail: null, ...patch,
});

// ---------------------------------------------------------------- questionari standard

const q = (id: string, kind: Kind, label: string, patch: Partial<Question> = {}) => newQuestion(kind, { id, label, ...patch });
const req = { required: true };
const INTRO = "Bastano circa 10 minuti. Le risposte le leggi tu e chi ti ha mandato il questionario, nessun altro.";

/** Gli id sono fissi: servono a riproporre all'atleta ciò che ha già risposto. */
export const DEFAULTS: Record<AssignmentType, QuestionnaireContent> = {
  coaching: {
    title: "Anamnesi sportiva",
    intro: INTRO,
    questions: [
      q("s-obiettivi", "section", "Obiettivi"),
      q("obiettivo", "choice", "Qual è il tuo obiettivo principale?", { ...req, options: ["Aumentare la massa muscolare", "Perdere grasso", "Diventare più forte", "Migliorare in uno sport", "Preparare una gara", "Stare bene"] }),
      q("obiettivo-dettaglio", "long", "Cosa vorresti ottenere nei prossimi mesi?"),
      q("scadenza", "date", "Hai una data da rispettare?", { help: "Per esempio una gara." }),
      q("s-esperienza", "section", "Allenamento"),
      q("esperienza", "choice", "Da quanto ti alleni con regolarità?", { ...req, options: ["Non mi alleno", "Meno di 6 mesi", "Da 6 mesi a 2 anni", "Da 2 a 5 anni", "Più di 5 anni"] }),
      q("sport", "text", "Quali sport pratichi o hai praticato?"),
      q("giorni", "multi", "In quali giorni puoi allenarti?", { ...req, options: ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"] }),
      q("durata", "number", "Quanto tempo hai per una seduta?", { unit: "minuti" }),
      q("luogo", "multi", "Dove ti alleni?", { options: ["Palestra", "Casa", "All'aperto", "Piscina"] }),
      q("attrezzi", "long", "Quali attrezzi hai a disposizione?", { help: "Serve soprattutto se ti alleni a casa." }),
      q("esercizi", "long", "Ci sono esercizi che non puoi o non vuoi fare?"),
      q("s-salute", "section", "Salute"),
      q("limiti-medico", "yesno", "Un medico ti ha mai sconsigliato o limitato l'attività fisica?", { ...req, detail: "Per quale motivo?" }),
      q("sintomi", "yesno", "Durante lo sforzo hai mai avuto dolore al petto, svenimenti o affanno insolito?", { ...req, detail: "Quando e cosa è successo?" }),
      q("patologie", "yesno", "Hai malattie del cuore, della respirazione, del metabolismo o altre patologie?", { ...req, detail: "Quali?" }),
      q("infortuni", "yesno", "Hai avuto infortuni o operazioni?", { ...req, detail: "Quali, e quando?" }),
      q("dolori", "yesno", "Hai dolori in questo periodo?", { ...req, detail: "Dove, e con quali movimenti?" }),
      q("farmaci", "yesno", "Prendi farmaci?", { detail: "Quali?" }),
      q("gravidanza", "yesno", "Sei in gravidanza o hai partorito nell'ultimo anno?"),
      q("certificato", "yesno", "Hai un certificato medico valido per l'attività sportiva?", { detail: "Quando scade?" }),
      q("s-vita", "section", "Vita di tutti i giorni"),
      q("lavoro", "choice", "Com'è la tua giornata tipo?", { options: ["Quasi sempre seduto", "In piedi o in movimento", "Lavoro fisico pesante", "A turni"] }),
      q("sonno", "number", "Quante ore dormi di solito?", { unit: "ore" }),
      q("stress", "scale", "Quanto stress senti in questo periodo?", { help: "1 è poco, 10 è tantissimo." }),
      q("note", "long", "C'è altro che dovrei sapere?"),
    ],
  },
  nutrition: {
    title: "Anamnesi nutrizionale",
    intro: INTRO,
    questions: [
      q("s-obiettivi", "section", "Obiettivi e misure"),
      q("obiettivo", "choice", "Qual è il tuo obiettivo principale?", { ...req, options: ["Perdere peso", "Aumentare la massa muscolare", "Migliorare le prestazioni", "Mangiare in modo più sano", "Gestire un problema di salute"] }),
      q("altezza", "number", "Altezza", { ...req, unit: "cm" }),
      q("peso", "number", "Peso attuale", { unit: "kg" }),
      q("peso-storia", "long", "Come è cambiato il tuo peso negli ultimi anni?"),
      q("diete", "yesno", "Hai già seguito diete?", { detail: "Quali, e com'è andata?" }),
      q("s-salute", "section", "Salute"),
      q("allergie", "yesno", "Hai allergie alimentari?", { ...req, detail: "A cosa, e che reazione hai avuto?" }),
      q("intolleranze", "yesno", "Hai intolleranze o celiachia?", { ...req, detail: "Quali? Sono state diagnosticate?" }),
      q("patologie", "yesno", "Hai patologie diagnosticate?", { ...req, detail: "Quali?" }),
      q("farmaci", "yesno", "Prendi farmaci?", { ...req, detail: "Quali?" }),
      q("integratori", "yesno", "Prendi integratori?", { detail: "Quali, e quanto?" }),
      q("digestione", "yesno", "Hai spesso gonfiore, reflusso o altri disturbi digestivi?", { detail: "Quali, e quando?" }),
      q("rapporto-cibo", "yesno", "Hai o hai avuto un disturbo alimentare?", { help: "Se preferisci parlarne a voce, salta questa domanda.", detail: "Vuoi aggiungere qualcosa?" }),
      q("gravidanza", "yesno", "Sei in gravidanza o stai allattando?"),
      q("esami", "yesno", "Hai fatto esami del sangue negli ultimi 6 mesi?", { detail: "C'erano valori fuori norma?" }),
      q("s-abitudini", "section", "Come mangi"),
      q("alimentazione", "choice", "Che tipo di alimentazione segui?", { ...req, options: ["Onnivora", "Vegetariana", "Vegana", "Pescetariana", "Altro"] }),
      q("pasti", "number", "Quanti pasti fai al giorno, spuntini compresi?"),
      q("giornata-tipo", "long", "Racconta cosa mangi in una giornata normale", { ...req, help: "Dalla colazione alla cena, con gli orari." }),
      q("graditi", "long", "A quali cibi non vorresti rinunciare?"),
      q("sgraditi", "long", "Quali cibi non ti piacciono?"),
      q("fuori-casa", "choice", "Quante volte a settimana mangi fuori casa?", { options: ["Mai", "1 o 2", "Da 3 a 5", "Più di 5"] }),
      q("cucina", "choice", "Quanto tempo hai per cucinare?", { options: ["Quasi niente", "Circa 20 minuti", "Circa 40 minuti", "Mi piace cucinare con calma"] }),
      q("acqua", "number", "Quanta acqua bevi al giorno?", { unit: "litri" }),
      q("alcol", "choice", "Quanto spesso bevi alcolici?", { options: ["Mai", "Nei fine settimana", "Più volte a settimana", "Ogni giorno"] }),
      q("s-vita", "section", "Vita di tutti i giorni"),
      q("allenamenti", "number", "Quante volte ti alleni a settimana?"),
      q("orari", "long", "Quali sono i tuoi orari di lavoro, studio e allenamento?"),
      q("sonno", "number", "Quante ore dormi di solito?", { unit: "ore" }),
      q("stress", "scale", "Quanto stress senti in questo periodo?", { help: "1 è poco, 10 è tantissimo." }),
      q("note", "long", "C'è altro che dovrei sapere?"),
    ],
  },
};

// ---------------------------------------------------------------- scrittura delle domande

export type ContentForm = { title: string; intro: string; questions: Question[] };
export const contentForm = (c?: QuestionnaireContent): ContentForm =>
  c ? { title: c.title, intro: c.intro ?? "", questions: c.questions } : { title: "", intro: "", questions: [newQuestion("text")] };

export const isContentForm = (value: unknown): value is ContentForm => {
  const f = value as ContentForm | null;
  return !!f && typeof f.title === "string" && Array.isArray(f.questions) && f.questions.every((x) => x.kind in KINDS && Array.isArray(x.options));
};

/** Ripulisce le domande, o dice cosa manca e in quale (`at`). */
export function buildContent(form: ContentForm): { content?: QuestionnaireContent; error?: string; at?: number } {
  if (!form.title.trim()) return { error: "Dai un titolo al questionario." };
  if (!questionCount(form.questions)) return { error: "Aggiungi almeno una domanda." };
  const questions: Question[] = [];
  for (const [at, x] of form.questions.entries()) {
    const label = x.label.trim();
    if (!label) return { error: x.kind === "section" ? "Scrivi il titolo della sezione." : "Scrivi il testo della domanda.", at };
    const options = hasOptions(x.kind) ? [...new Set(x.options.map((o) => o.trim()).filter(Boolean))] : [];
    if (hasOptions(x.kind) && (options.length < 2 || options.length > 20)) return { error: `"${label}": servono da 2 a 20 risposte tra cui scegliere, una per riga.`, at };
    if (options.some((o) => o.length > 120)) return { error: `"${label}": ogni risposta può avere al massimo 120 caratteri.`, at };
    questions.push({
      id: x.id, kind: x.kind, label, options,
      help: x.help?.trim() || null,
      required: x.kind !== "section" && x.required,
      unit: x.kind === "number" ? x.unit?.trim() || null : null,
      detail: x.kind === "yesno" ? x.detail?.trim() || null : null,
    });
  }
  return { content: { title: form.title.trim(), intro: form.intro.trim() || null, questions } };
}

// ---------------------------------------------------------------- compilazione

/** Come sta nel modulo: i numeri restano testo finché non si invia. */
export type FormAnswer = string | string[] | { yes: boolean; detail: string };
export type AnswerForm = Record<string, FormAnswer>;

const isYesNo = (a: unknown): a is YesNo => typeof a === "object" && a !== null && !Array.isArray(a) && "yes" in a;

export const isAnswered = (a: FormAnswer | undefined) => a !== undefined && (typeof a === "string" ? a.trim() !== "" : Array.isArray(a) ? a.length > 0 : true);

/** Riporta nel modulo delle risposte già date, tenendo solo quelle ancora adatte alla domanda. */
export function answerForm(questions: Question[], answers: Answers): AnswerForm {
  const out: AnswerForm = {};
  for (const x of questions) {
    const a = answers[x.id];
    if (a === undefined || x.kind === "section") continue;
    if (x.kind === "yesno") {
      if (isYesNo(a)) out[x.id] = { yes: a.yes, detail: a.detail ?? "" };
    } else if (x.kind === "multi") {
      const kept = Array.isArray(a) ? a.filter((o) => x.options.includes(o)) : [];
      if (kept.length) out[x.id] = kept;
    } else if (x.kind === "number" || x.kind === "scale") {
      if (typeof a === "number") out[x.id] = String(a).replace(".", ",");
    } else if (typeof a === "string" && (x.kind !== "choice" || x.options.includes(a))) out[x.id] = a;
  }
  return out;
}

/** Le risposte da inviare, oppure i problemi per id della domanda. */
export function buildAnswers(questions: Question[], form: AnswerForm): { answers: Answers; errors: Record<string, string> } {
  const answers: Answers = {};
  const errors: Record<string, string> = {};
  for (const x of questions) {
    if (x.kind === "section") continue;
    const a = form[x.id];
    if (a === undefined || !isAnswered(a)) {
      if (x.required) errors[x.id] = "Serve una risposta.";
    } else if (x.kind === "number") {
      const n = parseNumber(a as string);
      if (n === null || !(n >= 0 && n <= 1_000_000)) errors[x.id] = "Scrivi un numero, per esempio 7,5.";
      else answers[x.id] = n;
    } else if (x.kind === "scale") answers[x.id] = Number(a);
    else if (typeof a === "string") answers[x.id] = a.trim();
    else if (Array.isArray(a)) answers[x.id] = x.options.filter((o) => a.includes(o));
    else answers[x.id] = a.yes && a.detail.trim() ? { yes: true, detail: a.detail.trim() } : { yes: a.yes };
  }
  return { answers, errors };
}

/** Risposta da leggere, o null se manca. */
export function answerText(x: Question, a: Answer | undefined): string | null {
  if (a === undefined) return null;
  if (isYesNo(a)) return a.yes ? (a.detail ? `Sì. ${a.detail}` : "Sì") : "No";
  if (Array.isArray(a)) return a.join(", ");
  if (x.kind === "scale") return `${a} su 10`;
  if (typeof a === "number") return `${formatNumber(a, 2)}${x.unit ? ` ${x.unit}` : ""}`;
  return x.kind === "date" ? formatDate(a) : a;
}

// ---------------------------------------------------------------- database

export const questionnaireTemplatesKey = (userId: string | undefined, type: AssignmentType) => ["questionnaire-templates", userId, type];
export const questionnairesKey = (athleteId?: string) => ["questionnaires", athleteId];

const asQuestions = (value: Json) => value as unknown as Question[];

export async function fetchQuestionnaireTemplates(type: AssignmentType) {
  const rows = unwrap(
    await supabase.from("questionnaire_templates").select("id, title, intro, questions").eq("type", type).order("updated_at", { ascending: false }),
  );
  return rows.map((r) => ({ ...r, questions: asQuestions(r.questions) }));
}
export type QuestionnaireTemplate = Awaited<ReturnType<typeof fetchQuestionnaireTemplates>>[number];

export async function saveQuestionnaireTemplate(id: string | null, type: AssignmentType, content: QuestionnaireContent) {
  const values = { ...content, questions: content.questions as unknown as Json };
  const table = supabase.from("questionnaire_templates");
  const rows = unwrap(id ? await table.update(values).eq("id", id).select("id") : await table.insert({ ...values, type }).select("id"));
  if (!rows.length) throw new Error("Questionario non trovato.");
}

export async function deleteQuestionnaireTemplate(id: string) {
  const rows = unwrap(await supabase.from("questionnaire_templates").delete().eq("id", id).select("id"));
  if (!rows.length) throw new Error("Questionario non trovato.");
}

/** I questionari di un atleta. Con `sent` solo quelli mandati da quel professionista in quel ruolo. */
export async function fetchQuestionnaires(athleteId: string, sent?: { by: string; type: AssignmentType }) {
  let query = supabase
    .from("questionnaires")
    .select("id, type, title, intro, questions, answers, created_at, submitted_at, professional:profiles!questionnaires_professional_id_fkey(full_name)")
    .eq("athlete_id", athleteId);
  if (sent) query = query.eq("professional_id", sent.by).eq("type", sent.type);
  const rows = unwrap(await query.order("created_at", { ascending: false }));
  return rows.map((r) => ({ ...r, questions: asQuestions(r.questions), answers: r.answers as unknown as Answers }));
}
export type Questionnaire = Awaited<ReturnType<typeof fetchQuestionnaires>>[number];

export async function sendQuestionnaire(athleteId: string, type: AssignmentType, { title, intro, questions }: QuestionnaireContent) {
  const { error } = await supabase
    .from("questionnaires")
    .insert({ athlete_id: athleteId, type, title, intro, questions: questions as unknown as Json });
  if (error && "code" in error && error.code === "23505") throw new Error("L'ha già ricevuto e non l'ha ancora compilato.");
  if (error) throw new Error(error.message);
}

export async function deleteQuestionnaire(id: string) {
  const rows = unwrap(await supabase.from("questionnaires").delete().eq("id", id).select("id"));
  if (!rows.length) throw new Error("Non si può più eliminare: aggiorna la pagina.");
}

export async function submitQuestionnaire(id: string, answers: Answers) {
  unwrap(await supabase.rpc("submit_questionnaire", { _id: id, _answers: answers as unknown as Json }));
}
