import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveActiveRole, type AppRole } from "@/lib/roles";

const db = vi.hoisted(() => ({
  user: null as { id: string; email: string } | null,
  roles: [] as string[],
  error: null as { message: string } | null,
  pending: false,
  chosen: [] as unknown[],
  emit: (() => {}) as (event: string, session: unknown) => void,
}));

vi.mock("@/integrations/supabase/client", () => {
  const query = (table: string) => {
    const result = () =>
      table === "user_roles"
        ? { data: db.error ? null : db.roles.map((role) => ({ role })), error: db.error }
        : { data: table === "pending_role_choices" && db.pending ? [{ user_id: "u1" }] : [], error: null };
    const q: Record<string, unknown> = {
      maybeSingle: async () => ({ data: { full_name: "Test", avatar_url: null, granted_at: "2026-12-17T10:00:00Z" }, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve(result()).then(ok),
    };
    for (const m of ["select", "eq", "order", "limit", "in", "is"]) q[m] = () => q;
    return q;
  };
  return {
    supabase: {
      from: query,
      rpc: async (name: string, args: { _role: string }) => {
        if (name !== "choose_initial_role") return { data: null, error: null };
        db.chosen.push(args);
        db.roles = [args._role];
        db.pending = false;
        return { data: null, error: null };
      },
      auth: {
        onAuthStateChange: (cb: typeof db.emit) => {
          db.emit = cb;
          return { data: { subscription: { unsubscribe: () => {} } } };
        },
        getSession: async () => ({ data: { session: db.user ? { user: db.user } : null } }),
        signOut: async () => ({}),
      },
    },
  };
});

import App from "@/App";

const open = (path: string, roles: AppRole[], signedIn = true) => {
  db.user = signedIn ? { id: "u1", email: "u@x.it" } : null;
  db.roles = roles;
  window.history.pushState({}, "", path);
  render(<App />);
};
const expectPath = (path: string) => waitFor(() => expect(window.location.pathname).toBe(path));
const switcher = () => screen.queryByRole("combobox", { name: "Cambia ruolo attivo" });
const KEY = "movera.activeRole.u1";

beforeEach(() => {
  localStorage.clear();
  db.error = null;
  db.pending = false;
  db.chosen = [];
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView ??= () => {};
  Element.prototype.hasPointerCapture ??= () => false;
});
afterEach(cleanup);

describe("resolveActiveRole", () => {
  it("segue la priorità admin > coach > nutrizionista > atleta", () => {
    expect(resolveActiveRole(["atleta", "nutrizionista", "coach", "admin"], null)).toBe("admin");
    expect(resolveActiveRole(["atleta", "nutrizionista", "coach"], null)).toBe("coach");
    expect(resolveActiveRole(["atleta", "nutrizionista"], null)).toBe("nutrizionista");
  });
  it("usa il ruolo salvato solo se l'utente lo possiede ancora", () => {
    expect(resolveActiveRole(["coach", "atleta"], "atleta")).toBe("atleta");
    expect(resolveActiveRole(["coach", "atleta"], "admin")).toBe("coach");
    expect(resolveActiveRole(["user"], null)).toBeNull();
  });
});

describe("rotte protette", () => {
  it("senza login porta ad /auth", async () => {
    open("/app/coach", [], false);
    await expectPath("/auth");
  });

  it.each<[AppRole, string]>([
    ["admin", "/app/admin"],
    ["coach", "/app/coach"],
    ["nutrizionista", "/app/nutrizione"],
    ["atleta", "/app/atleta"],
  ])("/app porta %s a %s", async (role, home) => {
    open("/app", [role]);
    await expectPath(home);
  });

  it.each(["/app/admin", "/app/coach/atleti", "/app/nutrizione/piani"])(
    "un atleta non entra in %s",
    async (path) => {
      open(path, ["atleta"]);
      await expectPath("/app/atleta");
    },
  );

  it("un admin senza ruolo coach non entra nell'area coach", async () => {
    open("/app/coach", ["admin"]);
    await expectPath("/app/admin");
  });

  it("i vecchi URL portano alla pagina nell'area giusta", async () => {
    open("/app/schede", ["coach"]);
    await expectPath("/app/coach/schede");
  });

  it("chi non ha un'area vede un messaggio, senza loop di redirect", async () => {
    open("/app/coach", ["user"]);
    await screen.findByText("Nessuna area disponibile");
  });
});

describe("primo accesso senza ruolo", () => {
  it("chiede il ruolo, lo salva e apre l'area giusta", async () => {
    db.pending = true;
    open("/app", []);
    const next = await screen.findByRole("button", { name: "Continua" });
    expect(next).toBeDisabled();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    fireEvent.click(screen.getByRole("radio", { name: /Nutrizionista/ }));
    fireEvent.click(next);
    await expectPath("/app/nutrizione");
    expect(db.chosen).toEqual([{ _role: "nutrizionista" }]);
  });

  it("chi ha perso il ruolo non può sceglierne un altro", async () => {
    open("/app", []);
    await screen.findByText("Nessuna area disponibile");
    expect(screen.queryByRole("radio")).toBeNull();
  });
});

describe("ruoli multipli", () => {
  it("lo switcher non compare con un solo ruolo", async () => {
    open("/app/coach", ["coach", "user"]);
    await screen.findByText("Schede allenamento");
    expect(switcher()).toBeNull();
  });

  it("un link diretto attiva e salva il ruolo dell'area", async () => {
    open("/app/atleta", ["coach", "atleta"]);
    await screen.findByText("Il mio percorso");
    expect(window.location.pathname).toBe("/app/atleta");
    expect(localStorage.getItem(KEY)).toBe("atleta");
  });

  it("riapre con il ruolo salvato", async () => {
    localStorage.setItem(KEY, "nutrizionista");
    open("/app", ["coach", "nutrizionista"]);
    await expectPath("/app/nutrizione");
  });

  it("lo switcher cambia area e salva la scelta", async () => {
    open("/app", ["atleta", "coach"]);
    await screen.findByText("Schede allenamento");
    fireEvent.keyDown(switcher()!, { key: "Enter" });
    fireEvent.keyDown(await screen.findByRole("option", { name: "Atleta" }), { key: "Enter" });
    await expectPath("/app/atleta");
    await waitFor(() => expect(localStorage.getItem(KEY)).toBe("atleta"));
  });

  it("il refresh del token con errore di rete non fa perdere ruolo e pagina", async () => {
    open("/app/coach/schede", ["coach"]);
    const title = await screen.findByText("Schede di allenamento");
    db.error = { message: "network" };
    await act(async () => db.emit("TOKEN_REFRESHED", { user: { ...db.user } }));
    expect(screen.getByText("Schede di allenamento")).toBe(title);
    expect(window.location.pathname).toBe("/app/coach/schede");
  });
});
