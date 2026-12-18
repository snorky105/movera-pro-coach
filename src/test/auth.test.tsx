import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const signUp = vi.hoisted(() => vi.fn(async (_: unknown) => ({ data: { session: null }, error: null })));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signUp } } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null, loading: false }) }));

import AuthPage from "@/pages/Auth";

const show = (url: string) => render(<MemoryRouter initialEntries={[url]}><AuthPage /></MemoryRouter>);
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const fill = () => {
  type("Nome completo", "Zoe Blu");
  type("Email", "zoe@x.it");
  type("Password", "password1");
};
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Crea account" }));
const sentRole = () => (signUp.mock.calls[0][0] as { options: { data: { role: string } } }).options.data.role;

beforeEach(() => {
  signUp.mockClear();
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(cleanup);

describe("registrazione", () => {
  it("nessun ruolo preselezionato: senza scelta non si crea l'account", async () => {
    show("/auth");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Registrati" }));
    await screen.findByLabelText("Nome completo");
    for (const r of screen.getAllByRole("radio")) expect(r).not.toBeChecked();
    fill();
    submit();
    expect(signUp).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("radio", { name: /^Coach/ }));
    submit();
    await waitFor(() => expect(signUp).toHaveBeenCalledTimes(1));
    expect(sentRole()).toBe("coach");
  });
  it("il link dell'invito apre la registrazione come atleta", async () => {
    show("/auth?invito=atleta");
    fill();
    expect(screen.queryByRole("radio")).toBeNull();
    submit();
    await waitFor(() => expect(signUp).toHaveBeenCalledTimes(1));
    expect(sentRole()).toBe("atleta");
  });
  it("un altro valore nel link non assegna ruoli", () => {
    show("/auth?invito=admin");
    expect(screen.getByRole("tab", { name: "Accedi" })).toHaveAttribute("aria-selected", "true");
  });
});
