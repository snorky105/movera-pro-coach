// Testi delle email. Nessun dato sanitario: solo chi scrive e cosa fare.

export type Email = {
  id: string;
  kind: "invitation" | "invite" | "request" | "accepted" | "declined";
  recipient: string | null;
  actor_name: string | null;
  assignment_type: "coaching" | "nutrition";
  to_professional: boolean;
};

export type ContactMessage = { id: string; name: string; email: string; subject: string; message: string };

/** Messaggio dal modulo contatti, per la nostra casella: si risponde direttamente a chi ha scritto. */
export function renderContact(m: ContactMessage) {
  const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
  return {
    subject: `[Contatti] ${oneLine(m.subject)}`,
    reply_to: m.email,
    text: `Da: ${oneLine(m.name)} <${m.email}>\n\n${m.message}`,
  };
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Il nome lo sceglie l'utente e finisce nella posta di altre persone: si tengono solo
 * lettere, numeri e poca punteggiatura, e si spezzano i punti perché i client di posta
 * non trasformino "sito.it" in un link.
 */
export const safeName = (name: string | null, fallback: string) =>
  (name ?? "")
    .replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, " ")
    .replace(/\.(?=\S)/g, ". ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60) || fallback;

export function render(email: Email, appUrl: string) {
  const coaching = email.assignment_type === "coaching";
  const role = coaching ? "coach" : "nutrizionista";
  const proArea = `/app/${coaching ? "coach" : "nutrizione"}`;
  const fromPro = email.kind === "invitation" || email.kind === "invite" || !email.to_professional;
  const name = safeName(email.actor_name, fromPro ? `Un ${role}` : "Un atleta");

  const content = {
    invitation: {
      subject: `${name} ti invita su Movera`,
      lines: [
        `${name} vuole seguirti come ${role} su Movera.`,
        "Registrati usando questo indirizzo email e troverai l'invito ad aspettarti. Vedrà i tuoi dati solo se accetti.",
        `Se non conosci ${name}, ignora questa email: non succederà nulla.`,
      ],
      action: "Registrati",
      path: "/auth?invito=atleta",
    },
    invite: {
      subject: `${name} vuole seguirti su Movera`,
      lines: [`${name} vuole seguirti come ${role}.`, "Vedrà i tuoi dati solo se accetti l'invito."],
      action: "Rispondi all'invito",
      path: "/app/atleta/team",
    },
    request: {
      subject: `${name} ti ha scelto su Movera`,
      lines: [`${name} ti ha scelto come ${role} dalla vetrina.`, "Potrai vedere i suoi dati dopo aver accettato."],
      action: "Vedi la richiesta",
      path: `${proArea}/vetrina`,
    },
    accepted: email.to_professional
      ? {
          subject: `${name} ha accettato il tuo invito`,
          lines: [`Ora segui ${name} come ${role}.`],
          action: "Vedi i tuoi atleti",
          path: `${proArea}/atleti`,
        }
      : {
          subject: `${name} ha accettato la tua richiesta`,
          lines: [
            `${name} ora ti segue come ${role} e vede i dati che condividi.`,
            "Puoi sospendere o chiudere la condivisione quando vuoi.",
          ],
          action: "Apri il tuo team",
          path: "/app/atleta/team",
        },
    declined: {
      subject: "La tua richiesta su Movera non è stata accettata",
      lines: [`${name} non può seguirti in questo momento.`, "Puoi scegliere un altro professionista dalla vetrina."],
      action: "Torna alla vetrina",
      path: "/app/atleta/esplora",
    },
  }[email.kind];

  const url = appUrl.replace(/\/+$/, "") + content.path;
  const html = `<!doctype html><html lang="it"><body style="margin:0;padding:24px;background:#f4f5f7;font-family:Arial,sans-serif;color:#14171f">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px">
<p style="margin:0 0 24px;font-size:20px;font-weight:bold">Movera</p>
${content.lines.map((l) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.5">${escapeHtml(l)}</p>`).join("\n")}
<p style="margin:24px 0 0"><a href="${escapeHtml(url)}" style="display:inline-block;background:#14171f;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-size:16px">${escapeHtml(content.action)}</a></p>
</div></body></html>`;
  const text = [...content.lines, `${content.action}: ${url}`].join("\n\n");
  return { subject: content.subject, html, text };
}
