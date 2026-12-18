// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { deliver } from "../../supabase/functions/send-emails/deliver.ts";
import { render, renderContact, safeName, type ContactMessage, type Email } from "../../supabase/functions/send-emails/template.ts";

const email = (over: Partial<Email> = {}): Email => ({
  id: "e1", kind: "invitation", recipient: "zoe@x.it", actor_name: "Lara", assignment_type: "nutrition",
  to_professional: false, ...over,
});

describe("testo delle email", () => {
  it("il nome non può inserire markup, link o righe nuove", () => {
    expect(safeName('<a href="http://evil.it">Vinci</a>\r\nBcc: x@y.it', "x")).not.toMatch(/[<>"/:@\r\n]|\.\S/);
    expect(safeName("Dott.ssa Maria D'Amico-Verdi", "x")).toBe("Dott. ssa Maria D'Amico-Verdi");
    expect(safeName("  ", "Un coach")).toBe("Un coach");
    expect(safeName("a".repeat(200), "x")).toHaveLength(60);
  });
  it.each<[Partial<Email>, string]>([
    [{ kind: "invitation" }, "/auth?invito=atleta"],
    [{ kind: "invite" }, "/app/atleta/team"],
    [{ kind: "request", to_professional: true }, "/app/nutrizione/vetrina"],
    [{ kind: "request", to_professional: true, assignment_type: "coaching" }, "/app/coach/vetrina"],
    [{ kind: "accepted", to_professional: true }, "/app/nutrizione/atleti"],
    [{ kind: "accepted" }, "/app/atleta/team"],
    [{ kind: "declined" }, "/app/atleta/esplora"],
  ])("%o porta alla pagina giusta", (over, path) => {
    const r = render(email(over), "https://app.it/");
    expect(r.html).toContain(`href="https://app.it${path}"`);
    expect(r.text).toContain(`https://app.it${path}`);
  });
  it("senza nome usa il ruolo giusto", () => {
    expect(render(email({ actor_name: null }), "https://a.it").subject).toBe("Un nutrizionista ti invita su Movera");
    expect(render(email({ actor_name: null, kind: "request", to_professional: true }), "https://a.it").subject).toMatch(/^Un atleta/);
    expect(render(email({ actor_name: null, kind: "declined" }), "https://a.it").text).toMatch(/^Un nutrizionista/);
  });
});

describe("invio della coda", () => {
  const config = { supabaseUrl: "https://db", serviceKey: "sb_secret_x", resendKey: "re_x", from: "M <a@b.it>", appUrl: "https://app.it", contactTo: "hello@b.it" };
  const run = async (queue: Email[], resend: () => Response, contacts: ContactMessage[] = []) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const finished: unknown[] = [];
    const sent: RequestInit[] = [];
    const result = await deliver(config, async (url, init) => {
      if (url === "https://api.resend.com/emails") return sent.push(init), resend();
      if (url.endsWith("/rpc/claim_emails")) return Response.json(queue);
      if (url.endsWith("/rpc/claim_contact_messages")) return Response.json(contacts);
      finished.push(JSON.parse(String(init.body)));
      return new Response(null, { status: 204 });
    }, 0);
    return { result, finished, sent };
  };

  it("spedisce una volta con chiave di idempotenza e segna l'esito", async () => {
    const { result, finished, sent } = await run([email()], () => Response.json({ id: "r" }));
    expect(result).toEqual({ sent: 1, failed: 0 });
    expect(sent[0].headers).toMatchObject({ Authorization: "Bearer re_x", "Idempotency-Key": "e1" });
    expect(JSON.parse(String(sent[0].body))).toMatchObject({ from: "M <a@b.it>", to: ["zoe@x.it"] });
    expect(finished).toEqual([{ _id: "e1", _error: null, _retry: false }]);
  });
  it.each<[number, string, object]>([
    [503, "service_unavailable", { _retry: true }],
    [429, "rate_limit_exceeded", { _retry: true }],
    [422, "validation_error", { _retry: false, _error: "Resend 422 validation_error" }],
    [409, "invalid_idempotent_request", { _error: null }],
  ])("Resend %i %s", async (status, name, expected) => {
    const { finished } = await run([email()], () => Response.json({ name }, { status }));
    expect(finished[0]).toMatchObject(expected);
  });
  it("inoltra i messaggi di contatto alla nostra casella, con risposta a chi scrive", async () => {
    const contact = { id: "c1", name: "Ugo\nBcc: x", email: "ugo@x.it", subject: "Demo\r\nX", message: "Ciao <b>" };
    const { result, finished, sent } = await run([], () => Response.json({ id: "r" }), [contact]);
    expect(result).toEqual({ sent: 1, failed: 0 });
    expect(JSON.parse(String(sent[0].body))).toMatchObject({ to: ["hello@b.it"], reply_to: "ugo@x.it", subject: "[Contatti] Demo X" });
    expect(renderContact(contact).text).toBe("Da: Ugo Bcc: x <ugo@x.it>\n\nCiao <b>");
    expect(finished).toEqual([{ _id: "c1", _error: null, _retry: false }]);
  });
  it("un errore non blocca le email successive", async () => {
    let n = 0;
    const { result } = await run([email({ recipient: null }), email({ id: "e2" }), email({ id: "e3" })], () => {
      if (n++ === 0) throw new Error("rete");
      return Response.json({ id: "r" });
    });
    expect(result).toEqual({ sent: 1, failed: 2 });
  });
});
