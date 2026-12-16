import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));

// Modulo nuovo a ogni test: ricorda gli errori già inviati.
const load = async () => {
  vi.resetModules();
  return import("@/lib/reportError");
};
const sent = () => rpc.mock.calls.map(([, args]) => args);

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ error: null });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  window.history.pushState({}, "", "/app/coach/atleti/a0000000-0000-0000-0000-000000000001?x=1#access_token=abc");
});

it("toglie i dati personali da messaggio, stack e percorso", async () => {
  const { reportError } = await load();
  const e = new Error("Utente mario.rossi@mail.example.it a0000000-0000-0000-0000-000000000001 eyJhbGc.eyJzdWI.sig_x");
  e.stack = "at f (https://app.it/a.js?token=segreto:1:2)";
  reportError("script", e);
  expect(sent()).toEqual([expect.objectContaining({
    p_source: "script", p_message: "Utente [email] [id] [token]", p_stack: "at f (https://app.it/a.js)", p_path: "/app/coach/atleti/[id]",
  })]);
});

it("invia una volta gli errori uguali, al massimo 10 per pagina, e ignora il rumore", async () => {
  const { reportError } = await load();
  for (const m of ["Script error.", "TypeError: Failed to fetch", "ResizeObserver loop limit exceeded", ""]) reportError("script", new Error(m));
  reportError("script", undefined);
  reportError("script", Object.assign(new Error("x"), { stack: "at chrome-extension://abc/x.js" }));
  expect(rpc).not.toHaveBeenCalled();
  for (let i = 0; i < 30; i++) reportError("query", new Error(`e${i >> 1}`));
  expect(rpc).toHaveBeenCalledTimes(10);
});

it("non lancia se la segnalazione fallisce", async () => {
  const { reportError } = await load();
  rpc.mockRejectedValueOnce(new Error("giù"));
  reportError("query", "uno");
  rpc.mockImplementationOnce(() => { throw new Error("peggio"); });
  expect(() => reportError("query", "due")).not.toThrow();
});

it("un errore di rendering mostra un messaggio e viene segnalato", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await load();
  const { ErrorBoundary } = await import("@/components/ErrorBoundary");
  const Broken = () => { throw new Error("rotto"); };
  render(<ErrorBoundary><Broken /></ErrorBoundary>);
  screen.getByRole("button", { name: "Ricarica la pagina" });
  expect(sent()[0]).toMatchObject({ p_source: "render", p_message: "rotto" });
});
