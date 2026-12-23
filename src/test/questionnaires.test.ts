import { describe, expect, it } from "vitest";
import { answerForm, answerText, buildAnswers, buildContent, contentForm, DEFAULTS, newQuestion, type Question } from "@/lib/questionnaires";

const q = (id: string, kind: Question["kind"], patch: Partial<Question> = {}) => newQuestion(kind, { id, label: id, ...patch });

describe("questionari", () => {
  it("quelli standard si salvano così come sono", () => {
    for (const content of Object.values(DEFAULTS)) {
      expect(buildContent(contentForm(content))).toEqual({ content });
      expect(new Set(content.questions.map((x) => x.id)).size).toBe(content.questions.length);
    }
  });
  it("dice quale domanda è incompleta", () => {
    const form = (questions: Question[]) => ({ title: "T", intro: "", questions });
    expect(buildContent({ ...form([q("a", "text")]), title: " " }).error).toMatch("titolo");
    expect(buildContent(form([q("s", "section")])).error).toMatch("almeno una domanda");
    expect(buildContent(form([q("a", "text"), q("b", "text", { label: " " })])).at).toBe(1);
    expect(buildContent(form([q("a", "choice", { options: ["Uno", " Uno ", ""] })])).at).toBe(0);
  });
  it("toglie ciò che non serve al tipo scelto", () => {
    const { content } = buildContent({ title: " T ", intro: " ", questions: [q("a", "text", { options: ["x"], unit: "kg", detail: "y", help: " " })] });
    expect(content).toEqual({ title: "T", intro: null, questions: [{ id: "a", kind: "text", label: "a", help: null, required: false, options: [], unit: null, detail: null }] });
  });

  const questions = [
    q("s", "section"), q("inf", "yesno", { required: true, detail: "Quali?" }), q("ore", "number", { unit: "ore" }), q("str", "scale"),
    q("gio", "multi", { options: ["Lun", "Mar", "Mer"] }), q("obi", "choice", { options: ["Forza", "Massa"] }), q("nas", "date"),
  ];
  it("segnala risposte mancanti e numeri sbagliati", () => {
    expect(buildAnswers(questions, { ore: "otto" }).errors).toEqual({ inf: expect.any(String), ore: expect.any(String) });
  });
  it("converte le risposte e le riporta uguali nel modulo", () => {
    const form = { inf: { yes: true, detail: " Ginocchio " }, ore: "7,5", str: "4", gio: ["Mer", "Lun"], obi: "Massa", nas: "2026-10-02" };
    const { answers, errors } = buildAnswers(questions, form);
    expect(errors).toEqual({});
    expect(answers).toEqual({ inf: { yes: true, detail: "Ginocchio" }, ore: 7.5, str: 4, gio: ["Lun", "Mer"], obi: "Massa", nas: "2026-10-02" });
    expect(buildAnswers(questions, answerForm(questions, answers)).answers).toEqual(answers);
    expect(questions.slice(1).map((x) => answerText(x, answers[x.id]))).toEqual(["Sì. Ginocchio", "7,5 ore", "4 su 10", "Lun, Mer", "Massa", "2 ott 2026"]);
  });
  it("chi passa a no non manda il dettaglio scritto prima", () => {
    expect(buildAnswers(questions, { inf: { yes: false, detail: "Ginocchio" } }).answers).toEqual({ inf: { yes: false } });
  });
  it("non riporta risposte che la domanda non prevede più", () => {
    expect(answerForm(questions, { obi: "Altro", gio: ["Dom"], ore: "x", inf: "si" })).toEqual({});
  });
});
