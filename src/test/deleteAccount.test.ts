// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { deleteAccount } from "../../supabase/functions/delete-account/handler.ts";

const ID = "a0000000-0000-4000-8000-000000000001";
const caller = { authorization: "Bearer admin", apikey: "pub" };
type Options = { denied?: boolean; subscription?: boolean; renewals?: boolean; files?: Record<string, string[]>; stuck?: boolean };

/** Database e storage finti: registrano i passi nell'ordine in cui avvengono. */
function setup(o: Options = {}) {
  const files: Record<string, string[]> = { ...o.files };
  const steps: string[] = [];
  const headers: Record<string, unknown> = {};
  const cancel = vi.fn(async () => void steps.push("stripe"));
  const stop = vi.fn(async () => void steps.push("rinnovi"));
  const http = async (url: string, init: RequestInit) => {
    const path = url.replace("https://db/", "");
    const body = JSON.parse(String(init.body));
    const last = path.split("/").pop()!;
    headers[last] = init.headers;
    if (path.startsWith("rest/")) {
      steps.push(last);
      if (o.denied) return Response.json({ code: "42501", message: "Solo un amministratore può eliminare un account." }, { status: 403 });
      return last === "admin_account_summary" ? Response.json({ subscription: !!o.subscription, renewals: o.renewals }) : new Response(null, { status: 204 });
    }
    if (path.includes("/list/")) return Response.json((files[last] ?? []).slice(0, body.limit).map((name) => ({ name })));
    steps.push(`file ${last}`);
    if (o.stuck) return Response.json([]);
    expect(body.prefixes.every((p: string) => p.startsWith(`${ID}/`))).toBe(true);
    files[last] = files[last].slice(body.prefixes.length);
    return Response.json(body.prefixes.map((name: string) => ({ name })));
  };
  const run = (id: unknown = ID) => deleteAccount({ supabaseUrl: "https://db", serviceKey: "sb_secret_x" }, caller, id, cancel, stop, http);
  return { run, steps, headers, cancel };
}

describe("eliminazione di un account dal pannello admin", () => {
  it("se il database rifiuta non tocca né abbonamento né file", async () => {
    const t = setup({ denied: true, subscription: true, files: { avatars: ["avatar"] } });
    await expect(t.run()).rejects.toThrow("Solo un amministratore");
    expect(t.steps).toEqual(["admin_account_summary"]);
  });
  it("chiude l'abbonamento, svuota i file a pagine e solo alla fine elimina", async () => {
    const photos = Array.from({ length: 150 }, (_, i) => `${i}.jpg`);
    const t = setup({ subscription: true, files: { avatars: ["avatar"], "progress-photos": photos } });
    await t.run();
    expect(t.steps).toEqual([
      "admin_account_summary", "stripe", "file progress-photos", "file progress-photos", "file avatars", "admin_delete_account",
    ]);
    expect(t.cancel).toHaveBeenCalledWith(ID);
  });
  it("ferma anche i rinnovi tra atleta e professionista, prima di eliminare", async () => {
    const t = setup({ renewals: true });
    await t.run();
    expect(t.steps).toEqual(["admin_account_summary", "rinnovi", "admin_delete_account"]);
  });
  it("i permessi si chiedono con la sessione dell'admin, non con la chiave del server", async () => {
    const t = setup();
    await t.run();
    expect(t.cancel).not.toHaveBeenCalled();
    for (const rpc of ["admin_account_summary", "admin_delete_account"])
      expect(t.headers[rpc]).toMatchObject({ apikey: "pub", Authorization: "Bearer admin" });
  });
  it("un file che non si elimina ferma tutto", async () => {
    const t = setup({ stuck: true, files: { avatars: ["avatar"] } });
    await expect(t.run()).rejects.toThrow("file");
    expect(t.steps).not.toContain("admin_delete_account");
  });
  it("un id non valido non parte", async () => {
    const t = setup();
    for (const id of [null, "", "../avatars", `${ID}/x`]) await expect(t.run(id)).rejects.toThrow("non valido");
    expect(t.steps).toEqual([]);
  });
});
