import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HEALTH_CONSENT_VERSION } from "@/lib/consent";
import { addDays, toDay } from "@/lib/dates";

type Call = { table: string; op: string; args: unknown[]; filters: unknown[][] };
const db = vi.hoisted(() => ({
  tables: {} as Record<string, unknown[]>,
  calls: [] as Call[],
  signed: [] as unknown[][],
  invoked: [] as string[],
  rpc: {} as Record<string, unknown>,
  files: {} as Record<string, { id: string; name: string; created_at: string }[]>,
  invokeError: null as Error | null,
}));

vi.mock("@/integrations/supabase/client", () => {
  // I filtri .eq valgono per le colonne presenti nei dati di prova.
  const from = (table: string) => {
    const call: Call = { table, op: "select", args: [], filters: [] };
    db.calls.push(call);
    const rows = () =>
      ((db.tables[table] ?? []) as Record<string, unknown>[]).filter((r) =>
        call.filters.every(([m, k, v]) => m !== "eq" || !(String(k) in r) || r[String(k)] === v),
      );
    const q: Record<string, unknown> = {
      maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
      single: async () => ({ data: rows()[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows(), error: null }).then(ok),
    };
    for (const op of ["insert", "update", "upsert", "delete"])
      q[op] = (...args: unknown[]) => (Object.assign(call, { op, args }), q);
    for (const m of ["select", "order", "limit", "range"]) q[m] = () => q;
    for (const m of ["eq", "neq", "gt", "gte", "lte", "lt", "in", "is"])
      q[m] = (...a: unknown[]) => (call.filters.push([m, ...a]), q);
    return q;
  };
  return {
    supabase: {
      from,
      functions: {
        invoke: async (name: string, options?: { body?: unknown }) => {
          db.invoked.push(name);
          if (options?.body) db.calls.push({ table: name, op: "invoke", args: [options.body], filters: [] });
          return { data: null, error: db.invokeError };
        },
      },
      rpc: async (name: string, args: unknown) => {
        db.calls.push({ table: name, op: "rpc", args: [args], filters: [] });
        if ((args as { _athlete_id?: string })?._athlete_id === "rotto") return { data: null, error: new Error("no") };
        return { data: db.rpc[name] ?? "id", error: null };
      },
      storage: {
        from: (bucket: string) => ({
          list: async (path: string) => ({
            data: db.files[bucket] ?? [{ id: "f", name: "a.jpg", created_at: "2026-12-01T08:00:00Z" }],
            error: null,
            path,
          }),
          createSignedUrl: async (...a: unknown[]) => {
            db.signed.push([bucket, ...a]);
            return { data: { signedUrl: "https://signed.example/a.jpg" }, error: null };
          },
          remove: async (paths: string[]) => {
            db.calls.push({ table: bucket, op: "remove", args: [paths], filters: [] });
            const gone = db.files[bucket] ?? [];
            db.files[bucket] = [];
            return { data: gone, error: null };
          },
          getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn.example/${bucket}/${path}` } }),
          upload: async (...a: unknown[]) => {
            db.calls.push({ table: bucket, op: "upload", args: a, filters: [] });
            return { data: {}, error: null };
          },
        }),
      },
      auth: {
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
        getSession: async () => ({ data: { session: { user: { id: "me", email: "me@x.it" } } } }),
        signOut: async () => ({}),
        updateUser: async (...args: unknown[]) => {
          db.calls.push({ table: "auth", op: "updateUser", args, filters: [] });
          return { data: {}, error: null };
        },
      },
    },
  };
});

import App from "@/App";
import { mondayOf } from "@/lib/training";

const today = toDay(new Date());
const open = (path: string, roles: string[], tables: Record<string, unknown[]> = {}) => {
  db.tables = { health_consents: [{ granted_at: "2026-12-17T10:00:00Z" }], user_roles: roles.map((role, i) => ({ id: `r${i}`, user_id: "me", role })), ...tables };
  db.calls.length = 0;
  db.signed.length = 0;
  db.invoked.length = 0;
  window.history.pushState({}, "", path);
  render(<App />);
};
// Letture, anche se passano da rpc.
const READS = ["my_athletes_without_consent", "my_billing", "my_blocks", "my_athlete_payments"];
const writes = (op: string, table?: string) =>
  db.calls.filter((c) => c.op === op && (table ? c.table === table : !READS.includes(c.table)));
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const openTab = async (name: RegExp) => fireEvent.mouseDown(await screen.findByRole("tab", { name }));

beforeEach(() => {
  localStorage.clear();
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(cleanup);

describe("abbonamento", () => {
  const base = {
    source: "trial", plan: null, max_athletes: null, athletes: 3, members: 0, trial_ends_at: new Date(Date.now() + 20 * 864e5).toISOString(),
    has_customer: false, subscription: null, studio: null, invites: [],
  };
  const show = (over: object, path = "/app/abbonamento", roles = ["coach"], tables = {}) => {
    db.rpc.my_billing = { ...base, ...over };
    open(path, roles, tables);
  };
  afterEach(() => {
    delete db.rpc.my_billing;
    db.files = {};
  });

  it("in prova si sceglie un piano: il prezzo non parte dal browser", async () => {
    show({});
    expect(await screen.findByText("Prova gratuita: 20 giorni")).toBeInTheDocument();
    click("Scegli Pro");
    await waitFor(() => expect(writes("invoke", "billing")[0]?.args).toEqual([{ action: "checkout", plan: "pro", interval: "month" }]));
  });
  it("Studio: si sceglie quanti professionisti e il prezzo si aggiorna", async () => {
    show({});
    await screen.findByText("149 €");
    type("Professionisti, te compreso", "11");
    screen.getByText("451 €");
    click("Scegli Studio");
    await waitFor(() => expect(writes("invoke", "billing")[0]?.args).toEqual([{ action: "checkout", plan: "studio", seats: 11, interval: "month" }]));
  });
  it("Studio: chi è già abbonato cambia il numero, mai sotto i colleghi inseriti", async () => {
    show({ source: "subscription", plan: "studio", members: 4, subscription: { plan: "studio", seats: 5, status: "active", current_period_end: "2027-01-10T10:00:00Z", cancel_at_period_end: false } });
    const select = await screen.findByLabelText("Professionisti, te compreso");
    expect(within(select).getAllByRole("option")[0]).toHaveTextContent("5");
    screen.getByRole("button", { name: "Il tuo piano" });
    type("Professionisti, te compreso", "6");
    click("Passa a 6 professionisti");
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Passa a 6 professionisti" }));
    await waitFor(() => expect(writes("invoke", "billing")[0]?.args).toEqual([{ action: "change", plan: "studio", seats: 6, interval: "month" }]));
  });
  it("si può pagare un anno: due mesi gratis, anche da già abbonati", async () => {
    show({});
    await screen.findByText("39 €");
    click("Ogni anno, 2 mesi gratis");
    screen.getByText("390 €");
    screen.getByText("Invece di 468 €");
    click("Scegli Plus");
    await waitFor(() => expect(writes("invoke", "billing")[0]?.args).toEqual([{ action: "checkout", plan: "plus", interval: "year" }]));
    cleanup();
    show({ source: "subscription", plan: "pro", subscription: { plan: "pro", seats: 1, interval: "month", status: "active", current_period_end: "2027-01-10T10:00:00Z", cancel_at_period_end: false } });
    await screen.findByRole("button", { name: "Il tuo piano" });
    click("Ogni anno, 2 mesi gratis");
    click("Passa a pagamento annuale");
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Passa a pagamento annuale" }));
    await waitFor(() => expect(writes("invoke", "billing").at(-1)?.args).toEqual([{ action: "change", plan: "pro", interval: "year" }]));
  });
  it("con troppi atleti Starter non si può scegliere", async () => {
    show({ athletes: 16 });
    await screen.findByRole("button", { name: "Scegli Pro" });
    expect(screen.queryByRole("button", { name: "Scegli Starter" })).toBeNull();
  });
  it("da abbonati si cambia piano dopo conferma, e lo Studio gestisce i colleghi", async () => {
    show(
      { source: "subscription", plan: "studio", has_customer: true, members: 1, subscription: { plan: "studio", seats: 3, status: "active", current_period_end: "2027-01-10T10:00:00Z", cancel_at_period_end: false } },
      undefined, undefined, { studio_members: [{ id: "m1", email: "eva@x.it", member_id: null, owner_id: "me" }] },
    );
    await screen.findByText("eva@x.it");
    type("Email del collega", "ugo@x.it");
    click("Aggiungi");
    await waitFor(() => expect(writes("rpc", "studio_add_member")[0]?.args).toEqual([{ _email: "ugo@x.it" }]));
    click("Passa a Pro");
    expect(writes("invoke", "billing")).toHaveLength(0);
    expect(await screen.findByText(/colleghi del tuo studio non saranno più coperti/)).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Passa a Pro" }));
    await waitFor(() => expect(writes("invoke", "billing")[0].args).toEqual([{ action: "change", plan: "pro", interval: "month" }]));
  });
  it("l'avviso compare quando serve e mai agli atleti", async () => {
    show({ source: "expired" }, "/app/coach/atleti");
    expect(await screen.findByText(/Sei in sola lettura/)).toBeInTheDocument();
    cleanup();
    show({}, "/app/coach/atleti");
    await screen.findByRole("button", { name: "Invita Atleta" });
    expect(screen.queryByRole("link", { name: "Vai all'abbonamento" })).toBeNull();
    cleanup();
    show({}, "/app/abbonamento", ["atleta"]);
    expect(await screen.findByText(/Per gli atleti Movera è gratuito/)).toBeInTheDocument();
    expect(db.calls.some((c) => c.table === "my_billing")).toBe(false);
  });
  it("eliminando l'account l'abbonamento si chiude prima di tutto", async () => {
    db.files = { "progress-photos": [], avatars: [], "exercise-videos": [] };
    show({ subscription: { plan: "pro", seats: 1, status: "active", current_period_end: null, cancel_at_period_end: false } }, "/app/account");
    fireEvent.click(await screen.findByRole("button", { name: "Elimina il mio account" }));
    type("Scrivi ELIMINA", "ELIMINA");
    click("Elimina per sempre");
    await waitFor(() => expect(writes("rpc", "delete_my_account")).toHaveLength(1));
    const order = db.calls.map((c) => c.table);
    expect(order.indexOf("billing")).toBeGreaterThan(-1);
    expect(order.indexOf("billing")).toBeLessThan(order.indexOf("delete_my_account"));
  });
});

describe("consenso ai dati sanitari", () => {
  it("senza consenso l'area atleta resta chiusa e serve una scelta esplicita", async () => {
    open("/app/atleta/diario", ["atleta"], { health_consents: [] });
    const button = await screen.findByRole("button", { name: "Do il consenso" });
    const box = screen.getByRole("checkbox", { name: /Acconsento al trattamento/ });
    expect(box).not.toBeChecked();
    expect(button).toBeDisabled();
    expect(db.calls.some((c) => c.table === "food_diary_entries")).toBe(false);
    fireEvent.click(box);
    db.tables.health_consents = [{ granted_at: "2026-12-17T10:00:00Z" }];
    fireEvent.click(button);
    await waitFor(() => expect(screen.queryByText("I tuoi dati sanitari")).toBeNull());
    expect(writes("rpc", "grant_health_consent")[0].args).toEqual([{ _version: HEALTH_CONSENT_VERSION }]);
  });
  it("dall'account si revoca, dopo conferma", async () => {
    open("/app/account", ["atleta"]);
    fireEvent.click(await screen.findByRole("button", { name: "Revoca consenso" }));
    expect(writes("rpc", "withdraw_health_consent")).toHaveLength(0);
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Revoca consenso" }));
    await waitFor(() => expect(writes("rpc", "withdraw_health_consent")).toHaveLength(1));
  });
  it("al coach non viene chiesto", async () => {
    open("/app/account", ["coach"], { health_consents: [] });
    await screen.findByRole("region", { name: "I tuoi dati" });
    expect(screen.queryByText("Consenso ai dati sanitari")).toBeNull();
  });
  it("il coach sa quando manca il consenso dell'atleta", async () => {
    db.rpc.my_athletes_without_consent = ["ath"];
    open("/app/coach/atleti/ath", ["coach"], {
      athlete_assignments: [{ id: "as", athlete_id: "ath", invited_email: null, athlete: { full_name: "Ada" } }],
    });
    await screen.findByText(/non ha dato il consenso/);
    expect(screen.queryByRole("tab")).toBeNull();
    delete db.rpc.my_athletes_without_consent;
  });
  it("la versione coincide con quella del database", () => {
    const files = import.meta.glob<string>("/supabase/migrations/*.sql", { query: "?raw", import: "default", eager: true });
    const sql = Object.keys(files).sort().map((f) => files[f]).join("\n");
    const versions = [...sql.matchAll(/function public\.health_consent_version\(\)\s+returns text.*select '([^']+)'/g)];
    expect(versions.at(-1)?.[1]).toBe(HEALTH_CONSENT_VERSION);
  });
});

const workout = (status: string) => ({
  id: `w-${status}`, athlete_id: "ath", title: `Scheda ${status}`, description: null, status, owner: "professional",
  start_date: null, end_date: null,
  blocks: [{
    id: "b1", position: 0, title: "Giorno A", notes: null,
    exercises: [{
      id: "e1", position: 0, exercise_name: "Squat", kind: "load", sets: 2, reps: "5", load_kg: 100,
      distance_m: null, duration_s: null,
      rest_seconds: 120, rpe: 8, notes: null,
    }],
  }],
});
const diet = (status: string) => ({
  id: `n-${status}`, athlete_id: "ath", title: `Dieta ${status}`, description: null, status, owner: "professional",
  start_date: null, end_date: null, kcal_target: 2200, protein_g: 160, carbs_g: 240, fat_g: 60,
  meals: [{
    id: "m1", position: 0, day_of_week: null, meal_type: "lunch", name: "Pranzo", description: "Riso",
    notes: "nota", kcal: 700, protein_g: 40, carbs_g: 90, fat_g: 15,
  }],
});
const linked = (assignment_type: string) => ({
  id: "as", professional_id: "me", athlete_id: "ath", assignment_type, status: "active", initiated_by: "professional",
  invited_email: "a@x.it", created_at: "2026-12-01T08:00:00Z", athlete: { full_name: "Alice" },
});

describe("admin: ruoli multipli", () => {
  const tables = {
    profiles: [
      { id: "me", full_name: "Io", created_at: "2026-01-01" },
      { id: "u2", full_name: "Bob", created_at: "2026-01-01" },
    ],
    user_roles: [
      { id: "1", user_id: "me", role: "admin" },
      { id: "2", user_id: "u2", role: "coach" },
    ],
  };
  it("aggiunge e toglie un ruolo senza toccare gli altri", async () => {
    open("/app/admin", [], tables);
    const bob = within(await screen.findByRole("group", { name: "Ruoli di Bob" }));
    expect(bob.getByRole("checkbox", { name: "Coach" })).toBeChecked();
    fireEvent.click(bob.getByRole("checkbox", { name: "Nutrizionista" }));
    await waitFor(() => expect(writes("insert", "user_roles")).toHaveLength(1));
    expect(writes("insert")[0].args[0]).toEqual({ user_id: "u2", role: "nutrizionista" });
    expect(writes("delete")).toHaveLength(0);
    await waitFor(() => expect(bob.getByRole("checkbox", { name: "Coach" })).toBeEnabled());
    fireEvent.click(bob.getByRole("checkbox", { name: "Coach" }));
    await waitFor(() => expect(writes("delete", "user_roles")).toHaveLength(1));
    expect(writes("delete")[0].filters).toEqual([["eq", "user_id", "u2"], ["eq", "role", "coach"]]);
  });
  it("non può togliersi il proprio ruolo admin", async () => {
    open("/app/admin", [], tables);
    const me = within(await screen.findByRole("group", { name: "Ruoli di Io" }));
    expect(me.getByRole("checkbox", { name: "Admin" })).toBeDisabled();
  });
});

describe("inviti e team", () => {
  it("il professionista vede i tre gruppi, invita col tipo della sua area e annulla", async () => {
    open("/app/nutrizione/atleti", ["nutrizionista"], {
      athlete_assignments: [
        linked("nutrition"),
        { ...linked("nutrition"), id: "p", status: "pending", invited_email: "attesa@x.it", athlete: null },
      ],
      assignment_invitations: [{ id: "i1", email: "nuovo@x.it", expires_at: "2099-01-01T00:00:00Z" }],
    });
    expect(within(await screen.findByRole("region", { name: "Attivi" })).getByRole("link")).toHaveAttribute(
      "href", "/app/nutrizione/atleti/ath",
    );
    within(screen.getByRole("region", { name: "In attesa di accettazione" })).getByText("attesa@x.it");
    const emails = within(screen.getByRole("region", { name: "Inviti email inviati" }));
    emails.getByText("nuovo@x.it");

    fireEvent.click(emails.getByRole("button", { name: "Annulla invito" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Annulla invito" }));
    await waitFor(() => expect(writes("delete", "assignment_invitations")[0]?.filters).toEqual([["eq", "id", "i1"]]));

    click("Invita Atleta");
    type("Email dell'atleta", "z@x.it");
    click("Invita");
    await waitFor(() => expect(writes("rpc")).toHaveLength(1));
    expect(writes("rpc")[0]).toMatchObject({ table: "invite_athlete", args: [{ _email: "z@x.it", _type: "nutrition" }] });
  });

  it("l'atleta accetta subito e rifiuta solo dopo conferma", async () => {
    open("/app/atleta/team", ["atleta"], {
      athlete_assignments: [{
        id: "as", athlete_id: "me", status: "pending", initiated_by: "professional", assignment_type: "coaching",
        created_at: "2026-12-01T08:00:00Z", professional: { full_name: "Carl" },
      }],
    });
    await screen.findByText("Carl");
    click("Rifiuta");
    expect(writes("update")).toHaveLength(0);
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Rifiuta" }));
    await waitFor(() => expect(writes("update")[0]?.args).toEqual([{ status: "ended" }]));
    await waitFor(() => expect(screen.getByRole("button", { name: "Accetta" })).toBeEnabled());
    click("Accetta");
    await waitFor(() => expect(writes("update")[1]?.args).toEqual([{ status: "active" }]));
  });
});

describe("home atleta", () => {
  const row = {
    athlete_id: "me", checkin_date: today, weight_kg: 72.4, sleep_hours: 7, sleep_quality: 8, energy_level: 7,
    soreness_level: 3, steps: 9000, resting_hr: null, hrv_ms: null, shared: false,
  };
  it("precompila il check-in di oggi e aggiorna la stessa riga", async () => {
    open("/app/atleta", ["atleta"], { check_ins: [row] });
    expect(await screen.findByLabelText("Peso al mattino (kg)")).toHaveValue("72.4");
    expect(screen.getByRole("switch", { name: "Condividi con il mio team" })).not.toBeChecked();
    type("Peso al mattino (kg)", "71,9");
    type("Passi", "");
    click("Aggiorna check-in");
    await waitFor(() => expect(writes("upsert")).toHaveLength(1));
    expect(writes("upsert")[0].args).toEqual([
      {
        athlete_id: "me", checkin_date: today, weight_kg: 71.9, sleep_hours: 7, sleep_quality: 8,
        energy_level: 7, soreness_level: 3, steps: null, shared: false,
      },
      { onConflict: "athlete_id,checkin_date" },
    ]);
  });
  it("non salva valori fuori intervallo", async () => {
    open("/app/atleta", ["atleta"]);
    await screen.findByLabelText("Peso al mattino (kg)");
    type("Energia (1-10)", "11");
    click("Salva check-in");
    await screen.findByText(/tra 1 e 10/);
    expect(writes("upsert")).toHaveLength(0);
  });
  it("mostra le foto con URL firmato e carica nella propria cartella", async () => {
    open("/app/atleta/progressi", ["atleta"]);
    expect(await screen.findByRole("img", { name: /Foto progressi/ })).toHaveAttribute("src", "https://signed.example/a.jpg");
    expect(db.signed[0]).toEqual(["progress-photos", "me/a.jpg", 3600]);
    fireEvent.change(screen.getByLabelText("Scegli una foto"), {
      target: { files: [new File(["x"], "../../nome reale.png", { type: "image/png" })] },
    });
    await waitFor(() => expect(writes("upload", "progress-photos")).toHaveLength(1));
    expect(writes("upload")[0].args[0]).toMatch(/^me\/\d{4}-\d\d-\d\d_[0-9a-f-]{36}\.png$/);
  });
});

describe("scheda atleta", () => {
  const plans = {
    workout_plans: [workout("active"), workout("draft")],
    nutrition_plans: [diet("active"), diet("draft")],
  };
  it("coach: modifica le schede, vede solo il piano alimentare attivo, da scaricare ma non da cambiare", async () => {
    open("/app/coach/atleti/ath", ["coach"], { ...plans, athlete_assignments: [linked("coaching")] });
    await openTab(/^Allenamento$/);
    await screen.findByText("Scheda draft");
    click("Attiva");
    await waitFor(() => expect(writes("update", "workout_plans")[0]?.args).toEqual([{ status: "active" }]));

    await openTab(/Nutrizione \(sola lettura\)/);
    await screen.findByText("Dieta active");
    expect(screen.queryByText("Dieta draft")).toBeNull();
    screen.getByText("2200 kcal");
    expect(within(screen.getByRole("tabpanel")).getAllByRole("button").map((b) => b.textContent?.trim())).toEqual(["Scarica PDF"]);
    expect(screen.queryByRole("tab", { name: "Anamnesi" })).toBeNull();
  });

  it("coach: salvando una scheda gli id degli esercizi restano gli stessi", async () => {
    open("/app/coach/atleti/ath", ["coach"], {
      workout_plans: [workout("active")], athlete_assignments: [linked("coaching")],
    });
    await openTab(/^Allenamento$/);
    fireEvent.click(await screen.findByRole("button", { name: "Modifica" }));
    expect(screen.queryByLabelText("Carico (kg)")).toBeNull(); // il carico lo sceglie l'atleta
    screen.getByText(/Carico indicato in passato: 100 kg/);
    type("Ripetizioni", "6");
    click("Salva");
    await waitFor(() => expect(writes("rpc")).toHaveLength(1));
    expect(writes("rpc")[0]).toMatchObject({
      table: "save_workout_plan",
      args: [{
        _athlete_id: "ath",
        _plan: { id: "w-active", blocks: [{ id: "b1", exercises: [{ id: "e1", load_kg: 100, reps: "6", sets: 2 }] }] },
      }],
    });
  });

  it("coach: assegna tecniche dall'elenco e personali; l'atleta le vede", async () => {
    open("/app/coach/atleti/ath", ["coach"], { workout_plans: [workout("active")], athlete_assignments: [linked("coaching")] });
    await openTab(/^Allenamento$/);
    fireEvent.click(await screen.findByRole("button", { name: "Modifica" }));
    click("Dettagli");
    fireEvent.click(screen.getByLabelText("Drop set"));
    type("Altra tecnica", "Serie della casa");
    click("Aggiungi tecnica");
    type("Nota sulla tecnica", "Solo l'ultima serie");
    click("Salva");
    await waitFor(() => expect(writes("rpc", "save_workout_plan")).toHaveLength(1));
    const extra = { techniques: ["Drop set", "Serie della casa"], technique_note: "Solo l'ultima serie" };
    expect(writes("rpc")[0].args).toMatchObject([{ _plan: { blocks: [{ exercises: [extra] }] } }]);
    cleanup();
    const plan = workout("active");
    open("/app/atleta/schede", ["atleta"], { workout_plans: [{ ...plan, athlete_id: "me", blocks: [{ ...plan.blocks[0], exercises: [{ ...plan.blocks[0].exercises[0], ...extra }] }] }] });
    await screen.findByText("Serie della casa");
    screen.getByText("Drop set");
    screen.getByText("Solo l'ultima serie");
  });

  it("coach: divide le serie di un esercizio; l'atleta lo legge una volta sola e registra ogni gruppo", async () => {
    open("/app/coach/atleti/ath", ["coach"], { workout_plans: [workout("active")], athlete_assignments: [linked("coaching")] });
    await openTab(/^Allenamento$/);
    fireEvent.click(await screen.findByRole("button", { name: "Modifica" }));
    click("Dettagli");
    click("Serie con parametri diversi");
    const second = within(screen.getByRole("group", { name: "Gruppo di serie 2" }));
    fireEvent.change(second.getByLabelText("Serie"), { target: { value: "3" } });
    fireEvent.change(second.getByLabelText("Ripetizioni"), { target: { value: "10-12" } });
    click("Salva");
    await waitFor(() => expect(writes("rpc", "save_workout_plan")).toHaveLength(1));
    const { _plan } = writes("rpc")[0].args[0] as { _plan: { blocks: { exercises: object[] }[] } };
    expect(_plan.blocks[0].exercises).toMatchObject([
      { id: "e1", sets: 2, reps: "5", load_kg: 100, continues: false }, { id: null, exercise_name: "Squat", sets: 3, reps: "10-12", load_kg: null, continues: true },
    ]);
    cleanup();

    const plan = workout("active");
    const [e1] = plan.blocks[0].exercises;
    const e2 = { ...e1, id: "e2", position: 1, sets: 3, reps: "10-12", load_kg: null, continues: true };
    open("/app/atleta/schede", ["atleta"], { workout_plans: [{ ...plan, athlete_id: "me", blocks: [{ ...plan.blocks[0], exercises: [e1, e2] }] }] });
    await screen.findByText("5 serie in tutto");
    expect(screen.getAllByText("Squat")).toHaveLength(1);
    type("Gruppo 2, serie 1, ripetizioni", "12");
    fireEvent.click(within(screen.getByRole("form", { name: "Serie di Squat, gruppo 2" })).getByRole("button", { name: "Salva serie" }));
    await waitFor(() => expect(writes("upsert", "workout_set_logs")).toHaveLength(1));
    expect(writes("upsert")[0].args[0]).toMatchObject([{ workout_exercise_id: "e2", set_number: 1, reps: 12 }]);
  });

  it("coach: link e file per ogni esercizio; l'atleta li apre dalla scheda", async () => {
    open("/app/coach/atleti/ath", ["coach"], { workout_plans: [workout("active")], athlete_assignments: [linked("coaching")] });
    await openTab(/^Allenamento$/);
    fireEvent.click(await screen.findByRole("button", { name: "Modifica" }));
    click("Dettagli");
    type("Link al video", "youtu.be/aaaaaaaaaaa");
    const input = screen.getByLabelText("Carica video");
    fireEvent.change(input, { target: { files: [new File(["x"], "a.avi", { type: "video/x-msvideo" })] } });
    await screen.findByText(/Formato non supportato/);
    expect(writes("upload")).toHaveLength(0);
    fireEvent.change(screen.getByLabelText("Carica video"), { target: { files: [new File(["x"], "a.mp4", { type: "video/mp4" })] } });
    await screen.findByText("Sostituisci video");
    const path = writes("upload", "exercise-videos")[0].args[0];
    expect(path).toMatch(/^me\/[0-9a-f-]{36}\.mp4$/);
    click("Salva");
    await waitFor(() => expect(writes("rpc", "save_workout_plan")).toHaveLength(1));
    const video = { video_url: "https://youtu.be/aaaaaaaaaaa", video_path: path };
    expect(writes("rpc", "save_workout_plan")[0].args).toMatchObject([{ _plan: { blocks: [{ exercises: [video] }] } }]);
    cleanup();

    const plan = workout("active");
    open("/app/atleta/schede", ["atleta"], { workout_plans: [{ ...plan, athlete_id: "me", blocks: [{ ...plan.blocks[0], exercises: [{ ...plan.blocks[0].exercises[0], ...video }] }] }] });
    const watch = await screen.findByRole("button", { name: "Guarda su YouTube, Squat" });
    expect(document.querySelector("iframe, video")).toBeNull();
    fireEvent.click(watch);
    expect(screen.getByTitle("Esecuzione: Squat")).toHaveAttribute("src", expect.stringContaining("youtube-nocookie.com/embed/aaaaaaaaaaa"));
    click("Guarda l'esecuzione, Squat");
    expect(await screen.findByLabelText("Esecuzione: Squat")).toHaveAttribute("src", "https://signed.example/a.jpg");
    expect(db.signed[0]).toEqual(["exercise-videos", path, 3600]);
  });

  it("calendario sul telefono: link personale, che si rigenera solo dopo conferma", async () => {
    db.rpc.calendar_token = "ab".repeat(32);
    open("/app/atleta/calendario", ["atleta"]);
    fireEvent.click(await screen.findByRole("button", { name: "Calendario sul telefono" }));
    expect(await screen.findByLabelText("Link personale")).toHaveDisplayValue(new RegExp(`/functions/v1/calendar-feed/${"ab".repeat(32)}\\.ics$`));
    expect(screen.getByRole("link", { name: "Apple o altra app" }).getAttribute("href")).toMatch(/^webcal:/);
    expect(writes("rpc", "calendar_token").map((c) => c.args)).toEqual([[{ _rotate: false }]]);
    db.rpc.calendar_token = "cd".repeat(32);
    click("Rigenera link");
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Rigenera link" }));
    await waitFor(() => expect(screen.getByLabelText("Link personale")).toHaveDisplayValue(/cdcd\.ics$/));
    delete db.rpc.calendar_token;
  });

  it("coach: scheda attiva e metriche nella stessa schermata", async () => {
    const checkIn = (n: number, over: object) => ({
      athlete_id: "ath", checkin_date: addDays(today, -n), weight_kg: null, sleep_hours: null, sleep_quality: null, energy_level: null,
      soreness_level: null, steps: null, resting_hr: null, hrv_ms: null, shared: true, ...over,
    });
    const tables = {
      workout_plans: [workout("active"), workout("draft")],
      check_ins: [checkIn(0, { weight_kg: 80.5, steps: 8200 }), checkIn(8, { weight_kg: 81.5, steps: 7000 })],
    };
    open("/app/coach/atleti/ath", ["coach"], { ...tables, athlete_assignments: [linked("coaching")] });
    await screen.findByText("Scheda active");
    expect(screen.queryByText("Scheda draft")).toBeNull();
    screen.getByRole("button", { name: "Modifica" });
    const metrics = within(screen.getByRole("region", { name: "Metriche" }));
    const weight = within(await metrics.findByRole("listitem", { name: "Peso" }));
    weight.getByText("80,5 kg");
    weight.getByText(/▼ -1 kg/);
    weight.getByRole("img", { name: /Peso, ultimi 30 giorni: da 80,5 kg a 81,5 kg/ });
    within(metrics.getByRole("listitem", { name: "Sonno" })).getByText("Nessun dato condiviso");
    expect(metrics.queryByRole("listitem", { name: "HRV" })).toBeNull();
    click("Vedi andamento");
    await screen.findByRole("heading", { name: "Andamento peso" });
    cleanup();
    open("/app/nutrizione/atleti/ath", ["nutrizionista"], { ...tables, athlete_assignments: [linked("nutrition")] });
    await screen.findByRole("heading", { name: "Andamento peso" });
    expect(screen.queryByRole("tab", { name: "Panoramica" })).toBeNull();
  });

  it("coach: crea un esercizio dall'editor senza perdere le modifiche", async () => {
    open("/app/coach/atleti/ath", ["coach"], {
      workout_plans: [workout("active")], athlete_assignments: [linked("coaching")],
      custom_exercises: [{ id: "c1", name: "Spinta al landmine", muscle_group: "Spalle", video_url: "https://youtu.be/aaaaaaaaaaa", video_path: null }],
    });
    await openTab(/^Allenamento$/);
    fireEvent.click(await screen.findByRole("button", { name: "Modifica" }));
    click("Impostazioni");
    type("Titolo", "Titolo non salvato");
    click("Esercizi");
    click(/Dalla libreria/);
    fireEvent.click(await screen.findByLabelText("Plank"));
    fireEvent.change(screen.getByPlaceholderText("Cerca esercizio…"), { target: { value: "Spinta al landmine" } });
    click("Crea nuovo esercizio");
    expect(screen.getByLabelText("Nome dell'esercizio")).toHaveValue("Spinta al landmine");
    type("Gruppo muscolare", "Spalle");
    click("Crea e aggiungi alla scheda");
    await waitFor(() => expect(screen.queryByText("Scegli dalla libreria")).toBeNull());
    expect(writes("insert", "custom_exercises")[0].args).toEqual([{ user_id: "me", name: "Spinta al landmine", muscle_group: "Spalle", video_url: null, video_path: null }]);
    expect(writes("rpc", "save_workout_plan")).toHaveLength(0);
    click("Impostazioni");
    expect(screen.getByLabelText("Titolo")).toHaveValue("Titolo non salvato");
    click("Salva");
    await waitFor(() => expect(writes("rpc", "save_workout_plan")).toHaveLength(1));
    expect(writes("rpc", "save_workout_plan")[0].args).toMatchObject([{ _plan: { title: "Titolo non salvato", blocks: [{ exercises: [
      { id: "e1" }, { exercise_name: "Plank" }, { exercise_name: "Spinta al landmine", muscle: "Spalle", video_url: "https://youtu.be/aaaaaaaaaaa" },
    ] }] } }]);
  });

  it("coach: cerca, sceglie con Invio e ritrova gli ultimi valori", async () => {
    const plan = { ...workout("active"), created_by: "me" };
    open("/app/coach/atleti/ath", ["coach"], {
      workout_plans: [plan], athlete_assignments: [linked("coaching")], exercise_favorites: [{ name: "Leg curl" }],
    });
    await openTab(/^Allenamento$/);
    fireEvent.click(await screen.findByRole("button", { name: "Modifica" }));
    const field = screen.getByRole("combobox", { name: "Aggiungi esercizio" });
    fireEvent.focus(field);
    await screen.findByRole("option", { name: "Leg curl, Femorali, preferito" });
    screen.getByRole("option", { name: "Squat, Quadricipiti, ultima volta 2 x 5" });
    type("Aggiungi esercizio", "femorali");
    expect(field).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(field, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    screen.getByRole("dialog"); // Esc ha chiuso solo l'elenco
    type("Aggiungi esercizio", "femoral");
    fireEvent.keyDown(field, { key: "Enter" });
    expect(field).toHaveValue("");
    expect(screen.getByLabelText("Esercizio 2")).toHaveValue("Leg curl");
    // Cambiare esercizio su una riga salvata non cambia il suo id.
    type("Esercizio 1", "front");
    fireEvent.keyDown(screen.getByLabelText("Esercizio 1"), { key: "Enter" });
    click("Salva");
    await waitFor(() => expect(writes("rpc", "save_workout_plan")).toHaveLength(1));
    expect(writes("rpc", "save_workout_plan")[0].args).toMatchObject([{ _plan: { blocks: [{ exercises: [
      { id: "e1", exercise_name: "Front squat", sets: 2, reps: "5" },
      { id: null, exercise_name: "Leg curl", kind: "load", sets: 3, reps: "8-10", rest: "90s", rest_seconds: 90, load_kg: null },
    ] }] } }]);
  });

  it("coach: incolla un elenco e segna un preferito", async () => {
    open("/app/coach/atleti/ath", ["coach"], { workout_plans: [workout("active")], athlete_assignments: [linked("coaching")] });
    await openTab(/^Allenamento$/);
    fireEvent.click(await screen.findByRole("button", { name: "Modifica" }));
    click("Dettagli");
    click("Preferito");
    await waitFor(() => expect(writes("insert", "exercise_favorites")[0]?.args).toEqual([{ name: "Squat" }]));
    click("Incolla elenco");
    type("Elenco di esercizi", "Leg curl 3x12 rec 60s\nCorsa 5 km");
    screen.getByText("3 x 12, recupero 60s");
    click("Aggiungi (2)");
    click("Salva");
    await waitFor(() => expect(writes("rpc", "save_workout_plan")).toHaveLength(1));
    expect(writes("rpc", "save_workout_plan")[0].args).toMatchObject([{ _plan: { blocks: [{ exercises: [
      { id: "e1" }, { exercise_name: "Leg curl", sets: 3, reps: "12", rest_seconds: 60 }, { exercise_name: "Corsa", kind: "time", distance_m: 5000 },
    ] }] } }]);
  });

  it("coach: un carico salvato in passato si può togliere", async () => {
    open("/app/coach/atleti/ath", ["coach"], { workout_plans: [workout("active")], athlete_assignments: [linked("coaching")] });
    await openTab(/^Allenamento$/);
    fireEvent.click(await screen.findByRole("button", { name: "Modifica" }));
    click("Togli");
    click("Salva");
    await waitFor(() => expect(writes("rpc", "save_workout_plan")).toHaveLength(1));
    expect(writes("rpc")[0].args).toMatchObject([{ _plan: { blocks: [{ exercises: [{ id: "e1", load_kg: null }] }] } }]);
  });

  it("nutrizionista: modifica i piani, vede solo le schede attive, da scaricare ma non da cambiare", async () => {
    open("/app/nutrizione/atleti/ath", ["nutrizionista"], { ...plans, athlete_assignments: [linked("nutrition")] });
    await openTab(/Allenamento \(sola lettura\)/);
    await screen.findByText("Scheda active");
    expect(screen.queryByText("Scheda draft")).toBeNull();
    expect(within(screen.getByRole("tabpanel")).getAllByRole("button").map((b) => b.textContent?.trim())).toEqual(["Scarica PDF"]);

    await openTab(/^Nutrizione$/);
    fireEvent.click((await screen.findAllByRole("button", { name: "Modifica" }))[0]);
    click("Salva");
    await waitFor(() => expect(writes("rpc")).toHaveLength(1));
    expect(writes("rpc")[0]).toMatchObject({
      table: "save_nutrition_plan",
      args: [{ _plan: { kcal_target: 2200, days: [{ name: "Ogni giorno", kcal_target: 2200, meals: [{ name: "Pranzo", description: "Riso", notes: "nota", kcal: 700 }] }] } }],
    });
    screen.getByRole("tab", { name: "Anamnesi" });
  });

  describe("editor del piano alimentare", () => {
    const food = (id: string, name: string, over: object = {}) => ({
      id, created_by: null, name, category: "Cereali", swap_group: "carboidrati", kcal: 371, protein_g: 13, carbs_g: 71.5, fat_g: 1.5, fiber_g: 3.2,
      micros: { iron_mg: 1.3 }, portions: [], ...over,
    });
    const foods = [
      food("pasta", "Pasta di semola"),
      food("riso", "Riso basmati", { kcal: 365, protein_g: 7, carbs_g: 78, fat_g: 0.7 }),
      food("banana", "Banana", { category: "Frutta", swap_group: "frutta", kcal: 89, carbs_g: 20, portions: [{ label: "1 medio", grams: 118 }] }),
    ];
    const start = async (over: object = {}) => {
      open("/app/nutrizione/atleti/ath", ["nutrizionista"], { foods, athlete_assignments: [linked("nutrition")], ...over });
      await openTab(/^Nutrizione$/);
    };
    const saved = () => (writes("rpc", "save_nutrition_plan")[0].args[0] as { _plan: { days: { name: string; kind: string; meals: unknown[] }[] } })._plan;
    const add = async (meal: string, text: string) => {
      const field = screen.getByLabelText(`Aggiungi alimento a ${meal}`);
      fireEvent.change(field, { target: { value: text } });
      await waitFor(() => expect(within(screen.getByRole("listbox")).getAllByRole("option").length).toBeGreaterThan(1));
      fireEvent.keyDown(field, { key: "Enter" });
    };

    it("ON e OFF: alimenti da tastiera, sostituto equivalente, copia, attivazione", async () => {
      await start();
      fireEvent.click(await screen.findByRole("button", { name: "Nuovo piano" }));
      fireEvent.click(screen.getByRole("button", { name: /ON e OFF/ }));
      type("Calorie (kcal)", "600");
      await add("Pranzo", "pasta 80");
      await add("Spuntino", "banana");
      expect(screen.getByLabelText("Grammi di Banana")).toHaveValue("118");
      const totals = within(screen.getAllByRole("region", { name: "Totali di Giorno ON" })[0]);
      totals.getByText("402 kcal");
      totals.getByText("Mancano 198 kcal");

      click("Sostituti di Pasta di semola: 0");
      click("Riso basmati, 75 g");
      // Cambiando la quantità il sostituto segue.
      type("Grammi di Pasta di semola", "160");
      expect(screen.getByLabelText("Grammi di Riso basmati")).toHaveValue("145");

      fireEvent.keyDown(screen.getByRole("button", { name: "Altre azioni per Pranzo" }), { key: "Enter" });
      fireEvent.click(await screen.findByRole("menuitem", { name: "Copia in Giorno OFF" }));
      click("Riepilogo");
      await screen.findByRole("region", { name: "Questa settimana" });
      click("Salva e attiva");
      await waitFor(() => expect(writes("update", "nutrition_plans")[0]?.args).toEqual([{ status: "active" }]));
      expect(saved()).toMatchObject({
        id: null, kcal_target: null,
        days: [
          { name: "Giorno ON", kind: "training", kcal_target: 600, meals: [
            { name: "Spuntino", items: [{ food_id: "banana", grams: 118, portion_label: "1 medio" }] },
            { name: "Pranzo", kcal: 594, items: [{ food_id: "pasta", grams: 160, swaps: [{ food_id: "riso", grams: 145 }] }] },
          ] },
          { name: "Giorno OFF", kind: "rest", meals: [{ name: "Pranzo", items: [{ grams: 160 }] }] },
        ],
      });
    });

    it("pasto libero, grammi mancanti e giorni fissi", async () => {
      await start();
      fireEvent.click(await screen.findByRole("button", { name: "Nuovo piano" }));
      fireEvent.click(screen.getByRole("button", { name: /Uguale ogni giorno/ }));
      await add("Colazione", "riso 50");
      type("Grammi di Riso basmati", "");
      click("Salva bozza");
      await screen.findByText(/indica i grammi di "Riso basmati"/);
      expect(writes("rpc", "save_nutrition_plan")).toHaveLength(0);
      type("Grammi di Riso basmati", "62,5");

      const dinner = within(screen.getByRole("region", { name: "Cena" }));
      fireEvent.click(dinner.getByRole("checkbox"));
      fireEvent.change(dinner.getByLabelText("Calorie (kcal)"), { target: { value: "700" } });
      click("Lunedì");
      click("Salva bozza");
      await waitFor(() => expect(writes("rpc", "save_nutrition_plan")).toHaveLength(1));
      expect(saved().days).toMatchObject([{
        weekdays: [1], meals: [{ name: "Colazione", items: [{ grams: 62.5 }] }, { name: "Cena", is_flexible: true, kcal: 700, items: [] }],
      }]);
    });

    it("un alimento che manca si crea e si usa subito", async () => {
      await start();
      fireEvent.click(await screen.findByRole("button", { name: "Nuovo piano" }));
      fireEvent.click(screen.getByRole("button", { name: /Uguale ogni giorno/ }));
      const field = screen.getByLabelText("Aggiungi alimento a Cena");
      fireEvent.change(field, { target: { value: "bresaola 60" } });
      fireEvent.click(await screen.findByRole("option", { name: 'Crea "bresaola"' }));
      const form = within(await screen.findByRole("dialog", { name: "Nuovo alimento" }));
      fireEvent.click(form.getByRole("button", { name: "Crea e usa" }));
      await screen.findByText(/Calorie e macro sono obbligatori/);
      for (const [label, value] of [["Calorie (kcal)", "151"], ["Proteine (g)", "32"], ["Carboidrati (g)", "0"], ["Grassi (g)", "2"]])
        fireEvent.change(form.getByLabelText(label), { target: { value } });
      fireEvent.click(form.getByRole("button", { name: "Crea e usa" }));
      expect(await screen.findByLabelText("Grammi di bresaola")).toHaveValue("60");
      expect(writes("insert", "foods")[0].args[0]).toMatchObject({ name: "bresaola", kcal: 151, protein_g: 32, carbs_g: 0, fiber_g: null });
    });
  });

  describe("ricette e modelli di piano", () => {
    const per100 = { kcal: 371, protein_g: 13, carbs_g: 71.5, fat_g: 1.5 };
    const pasta = { id: "pasta", created_by: null, name: "Pasta di semola", category: "Cereali", swap_group: "carboidrati", ...per100, fiber_g: 3.2, micros: {}, portions: [] };
    const recipe = {
      id: "rec", title: "Pasta al forno", instructions: "Inforna.", servings: 2, prep_min: 40,
      ingredients: [{ food_id: "pasta", name: "Pasta di semola", category: "Cereali", grams: 200, per_100: per100 }],
    };
    const template = {
      id: "t1", title: "Massa", description: null,
      days: [{
        id: "d1", name: "Giorno ON", kind: "training", weekdays: [], workout_block_id: null, kcal_target: 2800, protein_g: null, carbs_g: null, fat_g: null, fiber_g: null, micro_targets: {},
        meals: [{
          id: "m1", name: "Pranzo", meal_type: "lunch", time_of_day: null, description: null, notes: null, is_flexible: false, kcal: 371, protein_g: 13, carbs_g: 71.5, fat_g: 1.5, fiber_g: null, alternatives: [],
          items: [{ id: "i1", food_id: "pasta", recipe_id: null, name: "Pasta di semola", category: "Cereali", swap_group: "carboidrati", grams: 100, portion_label: null, per_100: per100, ingredients: null, swap_basis: null, free_swap: false, notes: null, swaps: [] }],
        }],
      }],
    };
    const tables = { foods: [pasta], recipes: [recipe], nutrition_templates: [template], athlete_assignments: [linked("nutrition")] };
    const pick = async (label: string, text: string, option: RegExp) => {
      fireEvent.change(screen.getByLabelText(label), { target: { value: text } });
      fireEvent.click(await screen.findByRole("option", { name: option }));
    };

    it("una ricetta si scrive con i valori a porzione e si elimina dopo conferma", async () => {
      open("/app/nutrizione/ricette", ["nutrizionista"], tables);
      const card = within(await screen.findByRole("article", { name: "Pasta al forno" }));
      card.getByText(/2 porzioni, 40 min, a porzione 371 kcal/);
      click("Nuova ricetta");
      type("Nome della ricetta", "Pasta in bianco");
      type("Porzioni", "4");
      click("Salva ricetta");
      await screen.findByText("Aggiungi almeno un ingrediente.");
      await pick("Aggiungi ingrediente", "pasta 320", /^Pasta di semola/);
      screen.getByText(/Una porzione: 80 g a crudo, 297 kcal/);
      click("Salva ricetta");
      await waitFor(() => expect(writes("insert", "recipes")).toHaveLength(1));
      expect(writes("insert", "recipes")[0].args[0]).toMatchObject({
        title: "Pasta in bianco", servings: 4, prep_min: null, ingredients: [{ food_id: "pasta", grams: 320, category: "Cereali" }],
      });
      fireEvent.click(card.getByRole("button", { name: "Elimina" }));
      fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Elimina" }));
      await waitFor(() => expect(writes("delete", "recipes")[0]?.filters).toEqual([["eq", "id", "rec"]]));
    });

    it("da un modello nasce il piano dell'atleta, con una ricetta a porzioni", async () => {
      open("/app/nutrizione/atleti/ath", ["nutrizionista"], tables);
      await openTab(/^Nutrizione$/);
      fireEvent.click(await screen.findByRole("button", { name: "Da modello" }));
      fireEvent.click(await screen.findByRole("button", { name: /Massa/ }));
      await pick("Aggiungi alimento a Pranzo", "pasta forno 2", /^Ricetta Pasta al forno, 2 porzioni/);
      expect(screen.getByLabelText("Grammi di Pasta al forno")).toHaveValue("200");
      click("Salva bozza");
      await waitFor(() => expect(writes("rpc", "save_nutrition_plan")).toHaveLength(1));
      const { _plan } = writes("rpc", "save_nutrition_plan")[0].args[0] as { _plan: { id: null; days: { id: string; meals: { kcal: number; items: object[] }[] }[] } };
      expect(_plan).toMatchObject({ id: null, title: "Massa", kcal_target: 2800 });
      expect(_plan.days[0].id).not.toBe("d1");
      expect(_plan.days[0].meals[0]).toMatchObject({
        kcal: 1113, items: [{ grams: 100 }, { recipe_id: "rec", grams: 200, portion_label: "2 porzioni", notes: "Inforna.", ingredients: [{ grams: 200 }] }],
      });
    });

    it("un modello si modifica senza date né calendario e si assegna", async () => {
      open("/app/nutrizione/modelli", ["nutrizionista"], tables);
      await screen.findByText(/Giorno ON: 371 kcal/);
      click("Modifica");
      click("Impostazioni");
      expect(screen.queryByLabelText("Inizio")).toBeNull();
      type("Titolo", "Massa 2");
      click("Riepilogo");
      expect(screen.queryByRole("region", { name: "Questa settimana" })).toBeNull();
      click("Salva");
      await waitFor(() => expect(writes("update", "nutrition_templates")[0]?.args[0]).toMatchObject({ title: "Massa 2", days: [{ name: "Giorno ON" }] }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      click("Assegna");
      fireEvent.click(await screen.findByRole("checkbox", { name: "Alice" }));
      fireEvent.click(screen.getByRole("checkbox", { name: /Attiva subito/ }));
      click("Assegna (1)");
      await waitFor(() => expect(writes("update", "nutrition_plans")[0]?.args).toEqual([{ status: "active" }]));
      expect(writes("rpc", "save_nutrition_plan")[0].args[0]).toMatchObject({ _athlete_id: "ath", _plan: { title: "Massa" } });
    });

    it("un piano diventa un modello; un alimento proprio si corregge", async () => {
      open("/app/nutrizione/atleti/ath", ["nutrizionista"], { ...tables, nutrition_plans: [diet("active")] });
      await openTab(/^Nutrizione$/);
      fireEvent.click(await screen.findByRole("button", { name: "Salva come modello" }));
      await waitFor(() => expect(writes("insert", "nutrition_templates")[0]?.args[0]).toMatchObject({ title: "Dieta active", days: [{ name: "Ogni giorno" }] }));
      cleanup();
      open("/app/nutrizione/alimenti", ["nutrizionista"], { foods: [pasta, { ...pasta, id: "mio", created_by: "me", name: "Crackers" }] });
      await screen.findByRole("article", { name: "Crackers" });
      expect(screen.getAllByRole("article")).toHaveLength(1);
      click("Modifica");
      type("Calorie (kcal)", "410");
      fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Salva" }));
      await waitFor(() => expect(writes("update", "foods")[0]).toMatchObject({ args: [{ name: "Crackers", kcal: 410 }], filters: [["eq", "id", "mio"]] }));
    });
  });

  it("atleta non collegato: nessun dato", async () => {
    open("/app/coach/atleti/altro", ["coach"], { ...plans, athlete_assignments: [linked("coaching")] });
    await screen.findByText(/non è collegato a te/);
    expect(db.calls.some((c) => c.table === "workout_plans")).toBe(false);
  });
});

describe("atleta: schede e piano", () => {
  it("registra le serie di oggi e non può modificare la scheda", async () => {
    open("/app/atleta/schede", ["atleta"], {
      athlete_assignments: [{ ...linked("coaching"), athlete_id: "me" }],
      workout_plans: [{ ...workout("active"), athlete_id: "me" }, { ...workout("archived"), athlete_id: "me" }],
    });
    await screen.findByText("Scheda active");
    expect(screen.queryByText("Scheda archived")).toBeNull();
    await screen.findByLabelText("Serie 1, ripetizioni");
    expect(screen.queryByRole("button", { name: /Modifica|Archivia/ })).toBeNull();
    type("Serie 1, ripetizioni", "5");
    type("Serie 1, carico in kg", "102,5");
    click("Salva serie");
    await waitFor(() => expect(writes("upsert", "workout_set_logs")).toHaveLength(1));
    expect(writes("upsert")[0].args[0]).toEqual([{
      athlete_id: "me", workout_exercise_id: "e1", exercise_name: "Squat", log_date: today,
      set_number: 1, reps: 5, load_kg: 102.5, distance_m: null, duration_s: null,
    }]);
  });
  it("piani alimentari in sola lettura, anche senza nutrizionista", async () => {
    open("/app/atleta/nutrizione", ["atleta"], { nutrition_plans: [{ ...diet("active"), athlete_id: "me" }] });
    await screen.findByText("Dieta active");
    await screen.findByRole("button", { name: "Archivia" }); // piano di un nutrizionista che non lo segue più
    expect(screen.queryByRole("button", { name: /Modifica|Nuovo piano|Attiva|Elimina/ })).toBeNull();
  });
  it("l'atleta vede la giornata giusta, i sostituti e la spesa con le sue spunte", async () => {
    const per_100 = { kcal: 360, protein_g: 10, carbs_g: 75, fat_g: 1 };
    const item = (id: string, meal: string, name: string, grams: number, extra = {}) => ({
      id, position: 0, alternative_to: null, food_id: null, recipe_id: null, name, category: "Cereali", swap_group: null,
      grams, portion_label: null, per_100, ingredients: null, swap_basis: null, free_swap: false, notes: null, ...extra,
    });
    const day = (id: string, name: string, kind: string, position: number) => ({
      id, position, name, kind, weekdays: [], workout_block_id: null, kcal_target: null, protein_g: null, carbs_g: null, fat_g: null, fiber_g: null, micro_targets: {}, notes: null,
    });
    const lunch = (id: string, day_id: string, items: object[]) => ({ ...diet("active").meals[0], id, day_id, alternative_to: null, is_flexible: false, time_of_day: null, fiber_g: null, description: null, items });
    const plan = {
      ...diet("active"), athlete_id: "me", days: [day("on", "Giorno ON", "training", 0), day("off", "Giorno OFF", "rest", 1)],
      meals: [
        lunch("m-on", "on", [item("a", "m-on", "Pasta", 100), item("b", "m-on", "Riso", 95, { alternative_to: "a" })]),
        lunch("m-off", "off", [item("c", "m-off", "Farro", 60, {
          recipe_id: "r", name: "Insalata di farro", notes: "Cuoci il farro.", ingredients: [{ food_id: null, name: "Farro", category: "Cereali", grams: 240, per_100 }],
        })]),
      ],
    };
    open("/app/atleta/nutrizione", ["atleta"], {
      nutrition_plans: [plan],
      planned_workouts: [{ id: "p", athlete_id: "me", plan_id: "w", block_id: null, day: today, notes: null, plan: { title: "Forza", status: "active" }, block: null }],
    });
    expect(await screen.findByRole("button", { name: /^Oggi, .*allenamento$/ })).toHaveAttribute("aria-pressed", "true");
    screen.getByText("Giorno ON");
    screen.getByText(/Riso/);
    const other = screen.getAllByRole("button").find((b) => b.getAttribute("aria-pressed") === "false" && /\d/.test(b.getAttribute("aria-label") ?? ""))!;
    fireEvent.click(other);
    screen.getByText("Giorno OFF");
    screen.getByText("Farro, 60 g");
    screen.getByText("Cuoci il farro.");
    await openTab(/^Spesa$/);
    const pasta = await screen.findByRole("checkbox", { name: /^Pasta\s*100 g$/ });
    expect(screen.queryByRole("checkbox", { name: /Riso/ })).toBeNull();
    await waitFor(() => expect(pasta).toBeEnabled());
    fireEvent.click(pasta);
    await waitFor(() => expect(writes("upsert", "shopping_lists")).toHaveLength(1));
    expect(writes("upsert", "shopping_lists")[0].args[0]).toMatchObject({ athlete_id: "me", checked: ["pasta"] });
    expect(pasta).toBeChecked();
  });
});

describe("fase 3b", () => {
  const measure = (id: string, created_by: string) => ({
    id, created_by, athlete_id: "ath", measured_at: "2026-12-01", weight_kg: 80, body_fat_pct: null,
    muscle_mass_kg: null, chest_cm: null, waist_cm: 82, hips_cm: null, arm_cm: null, thigh_cm: null,
    notes: null, shared: true,
  });

  it("admin: riapre un invito chiuso riportandolo in attesa", async () => {
    open("/app/admin", ["admin"], {
      athlete_assignments: [{ ...linked("coaching"), status: "ended", ended_at: "2026-12-02T08:00:00Z", professional: { full_name: "Carl" } }, { ...linked("nutrition"), id: "x", athlete: { full_name: "Attiva" } }],
    });
    await openTab(/Inviti chiusi/);
    await screen.findByText("Carl");
    expect(screen.queryByText("Attiva")).toBeNull();
    click("Riapri invito");
    await waitFor(() => expect(writes("update", "athlete_assignments")).toHaveLength(1));
    expect(writes("update")[0]).toMatchObject({ args: [{ status: "pending" }], filters: [["eq", "id", "as"]] });
  });

  it("atleta: inserisce le misure e sceglie se condividerle", async () => {
    open("/app/atleta/progressi", ["atleta"]);
    fireEvent.click(await screen.findByRole("button", { name: "Nuove misure" }));
    click("Salva misure"); // vuoto: non salva
    type("Vita (cm)", "900"); // fuori limite: non salva
    click("Salva misure");
    expect(writes("insert")).toHaveLength(0);
    type("Vita (cm)", "81,5");
    fireEvent.click(screen.getByRole("switch", { name: "Condividi con il mio team" }));
    click("Salva misure");
    await waitFor(() => expect(writes("insert", "body_measurements")).toHaveLength(1));
    expect(writes("insert")[0].args[0]).toMatchObject({
      athlete_id: "me", measured_at: today, waist_cm: 81.5, hips_cm: null, shared: false,
    });
  });

  it("professionista: modifica solo le proprie misure e non tocca la condivisione", async () => {
    open("/app/nutrizione/progressi?atleta=ath", ["nutrizionista"], {
      athlete_assignments: [linked("nutrition")],
      body_measurements: [measure("mine", "me"), measure("other", "ath")],
    });
    const edit = await screen.findAllByRole("button", { name: /Modifica misure/ });
    expect(edit).toHaveLength(1);
    fireEvent.click(edit[0]);
    expect(screen.queryByRole("switch")).toBeNull();
    type("Vita (cm)", "80");
    click("Salva misure");
    await waitFor(() => expect(writes("update", "body_measurements")).toHaveLength(1));
    expect(writes("update")[0].filters).toEqual([["eq", "id", "mine"]]);
    expect(writes("update")[0].args[0]).toMatchObject({ waist_cm: 80 });
    expect(writes("update")[0].args[0]).not.toHaveProperty("shared");
  });

  it("dashboard: conteggi, check-in recenti e segnalazioni reali", async () => {
    open("/app/coach", ["coach"], {
      athlete_assignments: [linked("coaching"), { ...linked("coaching"), id: "p", athlete_id: "b", status: "pending" }, { ...linked("nutrition"), id: "n", athlete_id: "c", athlete: { full_name: "Altro ruolo" } }],
      check_ins: [{ athlete_id: "ath", checkin_date: today, weight_kg: 70, sleep_hours: 8, energy_level: 7, soreness_level: 9 }],
    });
    const alerts = within(await screen.findByRole("region", { name: "Da controllare (2)" }));
    alerts.getByText("Fatica alta: 9/10");
    alerts.getByText("Nessun programma di allenamento attivo");
    expect(within(screen.getByRole("region", { name: "Check-in recenti" })).getByRole("link")).toHaveAttribute("href", "/app/coach/atleti/ath");
    expect(screen.queryByText("Altro ruolo")).toBeNull();
    expect(db.calls.find((c) => c.table === "check_ins")?.filters).toContainEqual(["in", "athlete_id", ["ath"]]);
  });

  it("schede: il coach apre un atleta e può creare", async () => {
    open("/app/coach/schede", ["coach"], { athlete_assignments: [linked("coaching")], workout_plans: [workout("draft")] });
    await screen.findByText("Scheda draft");
    fireEvent.click(screen.getByRole("button", { name: /^Apri: Alice/ }));
    await screen.findByRole("button", { name: "Modifica" });
    expect(window.location.search).toBe("?atleta=ath");
  });

  it("piani: il coach vede solo quelli attivi, senza modifiche", async () => {
    const tables = { athlete_assignments: [linked("coaching")], nutrition_plans: [diet("active"), diet("draft")] };
    open("/app/coach/nutrizione", ["coach"], tables);
    await screen.findByText("Dieta active");
    expect(screen.queryByText("Dieta draft")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Apri: Alice/ }));
    await screen.findByText("2200 kcal");
    expect(screen.queryByRole("button", { name: /Modifica|Nuovo piano|Archivia/ })).toBeNull();
  });

  it("calendario: eventi reali, più serie nello stesso giorno sono un allenamento", async () => {
    const set = { athlete_id: "ath", log_date: today };
    open("/app/coach/calendario", ["coach"], { athlete_assignments: [linked("coaching")], workout_set_logs: [set, set] });
    const day = within(await screen.findByRole("region", { name: "Eventi del giorno" }));
    expect(await day.findAllByText("Allenamento svolto")).toHaveLength(1);
    expect(day.getAllByRole("link", { name: "Alice" })).toHaveLength(1);
  });

  it("senza atleti collegati nessuna lettura dei dati", async () => {
    open("/app/coach/calendario", ["coach"]);
    await screen.findByText(/Non hai ancora atleti collegati/);
    expect(db.calls.some((c) => c.table === "check_ins")).toBe(false);
  });
});

describe("fase 3c: vetrina", () => {
  const soon = new Date(Date.now() + 5 * 864e5).toISOString();
  const past = new Date(Date.now() - 864e5).toISOString();
  const pro = (id: string, display_name: string, over = {}) => ({
    id, user_id: `u-${id}`, role_type: "coach", display_name, avatar_url: null, headline: null, bio: null,
    specialties: [], sports: [], specialized_sports: [], city: null, works_online: true, is_listed: true, is_sponsored: false, sponsored_until: null, ...over,
  });
  const listed = [
    pro("a", "Anna"),
    pro("b", "Bea", { is_sponsored: true, sponsored_until: past }),
    pro("z", "Zoe", { is_sponsored: true, sponsored_until: soon, role_type: "nutrizionista" }),
    pro("h", "Nascosto", { is_listed: false }),
  ];
  const names = () =>
    within(screen.getByRole("list", { name: "Professionisti" })).getAllByRole("heading").map((h) => h.textContent);

  it("atleta free: sponsorizzati in corso per primi, filtro ruolo, richiesta dopo conferma", async () => {
    open("/app/atleta/esplora", ["atleta"], { professional_profiles: listed });
    await screen.findByText("Anna");
    expect(names()).toEqual(["Zoe", "Anna", "Bea"]);
    expect(screen.getAllByText(/Sponsorizzato/)).toHaveLength(1);
    click("Coach");
    expect(names()).toEqual(["Anna", "Bea"]);
    click("Nutrizionista");
    click("Richiedi collaborazione");
    expect(writes("rpc")).toHaveLength(0);
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Invia richiesta" }));
    await waitFor(() => expect(writes("rpc")).toHaveLength(1));
    expect(writes("rpc")[0]).toMatchObject({
      table: "request_professional", args: [{ p_professional_id: "u-z", p_type: "nutrition" }],
    });
  });

  it("chi è già collegato o già richiesto non si può richiedere di nuovo", async () => {
    const link = (professional_id: string, over: object) => ({
      ...linked("coaching"), id: professional_id, athlete_id: "me", professional_id, ...over,
    });
    open("/app/atleta/esplora", ["atleta"], {
      professional_profiles: listed,
      athlete_assignments: [link("u-a", { status: "pending", initiated_by: "athlete" }), link("u-b", {})],
    });
    expect(within(await screen.findByRole("listitem", { name: "Anna" })).getByRole("button", { name: "Richiesta inviata" })).toBeDisabled();
    within(screen.getByRole("listitem", { name: "Bea" })).getByRole("link", { name: "Nel tuo team" });
    within(screen.getByRole("listitem", { name: "Zoe" })).getByRole("button", { name: "Richiedi collaborazione" });
  });

  it("atleta: la propria richiesta si annulla ma non si accetta", async () => {
    open("/app/atleta/team", ["atleta"], {
      athlete_assignments: [{ ...linked("coaching"), athlete_id: "me", status: "pending", initiated_by: "athlete", professional: { full_name: "Ivan" } }],
    });
    const sent = within(await screen.findByRole("region", { name: "Richieste inviate" }));
    expect(screen.queryByRole("button", { name: "Accetta" })).toBeNull();
    fireEvent.click(sent.getByRole("button", { name: "Annulla richiesta" }));
    await waitFor(() => expect(writes("update")[0]?.args).toEqual([{ status: "ended" }]));
  });

  it("professionista: compila il profilo senza mai inviare la sponsorizzazione", async () => {
    open("/app/nutrizione/vetrina", ["nutrizionista"]);
    await screen.findByLabelText("Nome mostrato");
    type("Nome mostrato", "Nina");
    click("Aggiungi Dimagrimento");
    fireEvent.click(screen.getByRole("switch", { name: "Lavoro anche online" }));
    fireEvent.click(screen.getByRole("switch", { name: /Mostra il mio profilo/ }));
    click("Salva profilo"); // né online né città: non salva
    expect(writes("insert")).toHaveLength(0);
    type("Città", "Roma");
    click("Salva profilo");
    await waitFor(() => expect(writes("insert", "professional_profiles")).toHaveLength(1));
    expect(writes("insert")[0].args[0]).toEqual({
      user_id: "me", role_type: "nutrizionista", display_name: "Nina", avatar_url: null, headline: null, bio: null,
      specialties: ["Dimagrimento"], city: "Roma", works_online: false, is_listed: true,
    });
  });

  it("professionista: accetta la richiesta di un atleta", async () => {
    open("/app/coach/vetrina", ["coach"], {
      athlete_assignments: [
        { ...linked("coaching"), status: "pending", initiated_by: "athlete" },
        { ...linked("coaching"), id: "inv", status: "pending", athlete: { full_name: "Invitato" } },
      ],
    });
    fireEvent.click(await screen.findByRole("button", { name: "Accetta Alice" }));
    expect(screen.queryByText("Invitato")).toBeNull();
    await waitFor(() => expect(writes("update", "athlete_assignments")).toHaveLength(1));
    expect(writes("update")[0]).toMatchObject({ args: [{ status: "active" }], filters: [["eq", "id", "as"]] });
  });

  it("admin: sponsorizza per 30 giorni e disattiva", async () => {
    open("/app/admin", ["admin"], { professional_profiles: listed });
    await openTab(/Vetrina/);
    fireEvent.click(await screen.findByRole("button", { name: "Sponsorizza Anna di 30 giorni" }));
    await waitFor(() => expect(writes("update", "professional_profiles")).toHaveLength(1));
    const sent = writes("update")[0].args[0] as { is_sponsored: boolean; sponsored_until: string };
    expect(sent.is_sponsored).toBe(true);
    expect((Date.parse(sent.sponsored_until) - Date.now()) / 864e5).toBeCloseTo(30, 2);
    const off = screen.getByRole("button", { name: "Disattiva sponsorizzazione di Zoe" });
    await waitFor(() => expect(off).toBeEnabled());
    fireEvent.click(off);
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Disattiva" }));
    await waitFor(() => expect(writes("update", "professional_profiles")).toHaveLength(2));
    expect(writes("update")[1].args[0]).toEqual({ is_sponsored: false, sponsored_until: null });
  });
});

describe("fase 3d: atleta autonomo", () => {
  const mine = (plan: object) => ({ ...plan, athlete_id: "me", owner: "athlete" });

  it("crea una scheda propria e la salva per sé", async () => {
    open("/app/atleta/schede", ["atleta"]);
    fireEvent.click(await screen.findByRole("button", { name: "Nuova scheda" }));
    screen.getByText(/Le bozze le vedi solo tu/);
    type("Titolo", "Full body");
    click("Salva bozza");
    await waitFor(() => expect(writes("rpc")).toHaveLength(1));
    expect(writes("rpc")[0]).toMatchObject({
      table: "save_workout_plan", args: [{ _athlete_id: "me", _plan: { id: null, title: "Full body" } }],
    });
  });

  it("attiva la propria bozza; le serie si registrano solo sulle schede attive", async () => {
    open("/app/atleta/schede", ["atleta"], { workout_plans: [mine(workout("draft"))] });
    fireEvent.click(await screen.findByRole("button", { name: "Attiva" }));
    expect(screen.queryByRole("button", { name: "Salva serie" })).toBeNull();
    await waitFor(() => expect(writes("update", "workout_plans")[0]?.args).toEqual([{ status: "active" }]));
  });

  it("senza coach archivia la vecchia scheda, dopo conferma", async () => {
    open("/app/atleta/schede", ["atleta"], { workout_plans: [{ ...workout("active"), athlete_id: "me" }] });
    fireEvent.click(await screen.findByRole("button", { name: "Archivia" }));
    expect(screen.queryByRole("button", { name: "Modifica" })).toBeNull();
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Archivia" }));
    await waitFor(() => expect(writes("rpc")).toHaveLength(1));
    expect(writes("rpc")[0]).toMatchObject({
      table: "archive_former_plan", args: [{ p_type: "coaching", p_plan_id: "w-active" }],
    });
  });

  it("il coach legge la scheda dell'atleta senza poterla modificare", async () => {
    open("/app/coach/schede?atleta=ath", ["coach"], {
      athlete_assignments: [linked("coaching")],
      workout_plans: [{ ...workout("active"), owner: "athlete" }, { ...workout("archived"), owner: "athlete" }],
    });
    await screen.findByText("Scheda active");
    screen.getByText("Creato dall'atleta");
    expect(screen.queryByText("Scheda archived")).toBeNull();
    expect(screen.queryByRole("button", { name: /Modifica|Archivia/ })).toBeNull();
    screen.getByRole("button", { name: "Nuova scheda" });
  });
});

describe("fase 4: email", () => {
  afterEach(() => void (db.invokeError = null));

  it("invito riuscito anche se l'invio dell'email fallisce", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    db.invokeError = new Error("giù");
    open("/app/coach/atleti", ["coach"]);
    fireEvent.click(await screen.findByRole("button", { name: "Invita Atleta" }));
    type("Email dell'atleta", "z@x.it");
    click("Invita");
    await screen.findByText("Invito registrato");
    expect(db.invoked).toEqual(["send-emails"]);
    await waitFor(() => expect(warn).toHaveBeenCalled());
    warn.mockRestore();
  });
});

describe("fase 5: multisport e registro attività", () => {
  const sports = [{ id: "crossfit", name: "CrossFit" }, { id: "hyrox", name: "Hyrox" }, { id: "running", name: "Running" }];
  const pressed = (group: string, name: string) =>
    fireEvent.click(within(screen.getByRole("group", { name: group })).getByRole("button", { name }));

  it("il coach sceglie più sport e le specializzazioni; togliere lo sport toglie la specializzazione", async () => {
    open("/app/coach/vetrina", ["coach"], { sports });
    await screen.findByRole("button", { name: "Hyrox" });
    type("Nome mostrato", "Carl");
    for (const s of ["Hyrox", "Running", "CrossFit"]) pressed("Sport che segui", s);
    pressed("Specializzazioni", "Hyrox");
    pressed("Specializzazioni", "Running");
    pressed("Sport che segui", "Running");
    click("Salva profilo");
    await waitFor(() => expect(writes("insert", "professional_profiles")).toHaveLength(1));
    expect(writes("insert")[0].args[0]).toMatchObject({ sports: ["hyrox", "crossfit"], specialized_sports: ["hyrox"] });
  });

  it("il nutrizionista non ha gli sport", async () => {
    open("/app/nutrizione/vetrina", ["nutrizionista"], { sports });
    await screen.findByLabelText("Nome mostrato");
    expect(screen.queryByRole("group", { name: "Sport che segui" })).toBeNull();
  });

  it("la modifica di una scheda conserva lo sport", async () => {
    open("/app/coach/schede?atleta=ath", ["coach"], {
      sports, athlete_assignments: [linked("coaching")], workout_plans: [{ ...workout("draft"), sport: "hyrox" }],
    });
    await screen.findByText("Hyrox");
    click("Modifica");
    click("Salva bozza");
    await waitFor(() => expect(writes("rpc", "save_workout_plan")).toHaveLength(1));
    expect(writes("rpc", "save_workout_plan")[0].args[0]).toMatchObject({ _plan: { sport: "hyrox" } });
  });

  it("registro: descrive le voci, filtra e carica le pagine successive", async () => {
    const entry = (id: number, over = {}) => ({
      id, created_at: "2026-12-16T10:00:00Z", action: "workout.activated", actor_name: "Carl", is_mine: false,
      subject_name: "Io", about_me: true, detail: "Forza", ...over,
    });
    db.rpc = { get_activity: [entry(99, { action: "role.added", detail: "coach", actor_name: "Amministrazione" }), ...Array.from({ length: 49 }, (_, i) => entry(98 - i))] };
    open("/app/atleta/attivita", ["atleta"]);
    const list = within(await screen.findByRole("list", { name: "Attività" }));
    expect(list.getAllByRole("listitem")[0]).toHaveTextContent("Ruolo assegnato: CoachDa: Amministrazione, per: Te");
    expect(list.getAllByRole("listitem")[1]).toHaveTextContent('Scheda attivata: "Forza"Da: Carl, per: Te');
    click("Mostra altre");
    await waitFor(() => expect(writes("rpc", "get_activity")).toHaveLength(2));
    expect(writes("rpc")[1].args[0]).toMatchObject({ p_all: false, p_before: 50 });
    click("Ruoli");
    await waitFor(() => expect(writes("rpc")[2]?.args[0]).toMatchObject({ p_category: "role", p_before: null }));
    db.rpc = {};
  });

  it("admin: registro di tutta la piattaforma", async () => {
    db.rpc = { get_activity: [] };
    open("/app/admin", ["admin"]);
    await openTab(/Registro attività/);
    await screen.findByText("Nessuna attività registrata.");
    expect(writes("rpc")[0].args[0]).toMatchObject({ p_all: true });
    db.rpc = {};
  });
});

describe("fase 5b: errori dell'app", () => {
  it("admin: legge gli errori e li segna come risolti dopo conferma", async () => {
    open("/app/admin", ["admin"], {
      app_errors: [{
        fingerprint: "f1", source: "render", message: "Boom", stack: "at X", path: "/app/coach", user_agent: "UA",
        occurrences: 3, first_seen: "2026-12-15T10:00:00Z", last_seen: "2026-12-16T10:00:00Z", user: null,
      }],
    });
    await openTab(/Errori app/);
    const item = within(await screen.findByRole("list", { name: "Errori" }));
    item.getByText("Pagina bloccata");
    item.getByText("3 volte");
    fireEvent.click(item.getByRole("button", { name: "Risolto: Boom" }));
    expect(writes("delete")).toHaveLength(0);
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Risolto" }));
    await waitFor(() => expect(writes("delete", "app_errors")[0]?.filters).toEqual([["eq", "fingerprint", "f1"]]));
  });
});

describe("fase 6: account, ricerca, elenco atleti", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView ??= () => {};
  });
  afterEach(() => void (db.files = {}));

  it("account: cambia nome ed email, carica la foto in un percorso fisso", async () => {
    open("/app/account", ["coach"], { profiles: [{ id: "me", full_name: "Io", avatar_url: null }] });
    await screen.findByRole("heading", { name: "Il mio account" });
    expect(screen.getByRole("button", { name: "Salva nome" })).toBeDisabled();
    type("Nome e cognome", " Mario Rossi ");
    click("Salva nome");
    await waitFor(() => expect(writes("update", "profiles")[0]?.args).toEqual([{ full_name: "Mario Rossi" }]));
    type("Nuova email", "nuova@x.it");
    click("Cambia email");
    await waitFor(() => expect(writes("updateUser")[0]?.args[0]).toEqual({ email: "nuova@x.it" }));
    fireEvent.change(screen.getByLabelText("Scegli la foto del profilo"), {
      target: { files: [new File(["x"], "a.png", { type: "image/png" })] },
    });
    await waitFor(() => expect(writes("update", "profiles")).toHaveLength(2));
    expect(writes("upload", "avatars")[0].args[0]).toBe("me/avatar");
    expect(writes("update", "profiles")[1].args[0]).toMatchObject({
      avatar_url: expect.stringMatching(/^https:\/\/cdn\.example\/avatars\/me\/avatar\?v=\d+$/),
    });
  });

  it("account: si elimina solo scrivendo la parola, e prima spariscono i file", async () => {
    db.files = { "progress-photos": [{ id: "f", name: "a.jpg", created_at: "" }], avatars: [], "exercise-videos": [{ id: "v", name: "b.mp4", created_at: "" }] };
    vi.spyOn(console, "error").mockImplementation(() => {}); // jsdom non naviga
    open("/app/account", ["atleta"]);
    fireEvent.click(await screen.findByRole("button", { name: "Elimina il mio account" }));
    const confirm = await screen.findByRole("button", { name: "Elimina per sempre" });
    expect(confirm).toBeDisabled();
    type("Scrivi ELIMINA", "elimina");
    expect(confirm).toBeDisabled();
    type("Scrivi ELIMINA", "ELIMINA");
    fireEvent.click(confirm);
    await waitFor(() => expect(writes("rpc", "delete_my_account")).toHaveLength(1));
    const order = db.calls.filter((c) => c.op === "remove" || c.table === "delete_my_account").map((c) => c.table);
    expect(order).toEqual(["progress-photos", "exercise-videos", "delete_my_account"]);
    expect(writes("remove")[0].args).toEqual([["me/a.jpg"]]);
    vi.mocked(console.error).mockRestore();
  });

  it("la ricerca trova un atleta e ne apre la scheda", async () => {
    open("/app/coach/calendario", ["coach"], { athlete_assignments: [linked("coaching")] });
    fireEvent.click(await screen.findByRole("button", { name: /Cerca atleti e pagine/ }));
    fireEvent.change(await screen.findByPlaceholderText("Cerca..."), { target: { value: "alic" } });
    await waitFor(() => expect(screen.queryByRole("option", { name: "Dashboard" })).toBeNull());
    fireEvent.click(screen.getByRole("option", { name: "Alice" }));
    await waitFor(() => expect(window.location.pathname).toBe("/app/coach/atleti/ath"));
  });

  it("la campanella conta solo gli inviti a cui l'atleta deve rispondere", async () => {
    const link = (id: string, over: object) => ({ ...linked("coaching"), id, athlete_id: "me", professional: { full_name: "P" }, ...over });
    open("/app/atleta/calendario", ["atleta"], {
      athlete_assignments: [link("a", { status: "pending" }), link("b", { status: "pending", initiated_by: "athlete" }), link("c", {})],
    });
    fireEvent.click(await screen.findByRole("button", { name: "Notifiche: 1 da leggere" }));
    expect(await screen.findByRole("link", { name: "Inviti da rispondere: 1" })).toHaveAttribute("href", "/app/atleta/team");
  });
});

describe("fase 7: modelli e allenamenti per sport", () => {
  const sports = [{ id: "running", name: "Running", default_kind: "time" }];
  const plain = { sets: null, reps: null, load_kg: null, duration_s: null, rest_seconds: null, rpe: null, notes: null };
  const repeats = { ...plain, exercise_name: "Ripetute", kind: "time", sets: 2, distance_m: 400 };
  const template = {
    id: "t1", title: "Base 10 km", description: null, sport: "running",
    blocks: [{ title: "Martedì", notes: null, exercises: [repeats] }],
  };

  it("crea un modello di corsa: lo sport propone distanza e durata", async () => {
    open("/app/coach/modelli", ["coach"], { sports });
    fireEvent.click(await screen.findByRole("button", { name: "Nuovo modello" }));
    expect(screen.queryByLabelText("Inizio")).toBeNull();
    type("Titolo", "10 km");
    fireEvent.keyDown(screen.getByLabelText("Sport (facoltativo)"), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "Running" }));
    click("Esercizi");
    type("Aggiungi esercizio", "Lento");
    fireEvent.click(screen.getByRole("option", { name: 'Usa "Lento"' }));
    expect(screen.getByLabelText("Esercizio 1")).toHaveValue("Lento");
    expect(screen.queryByLabelText("Carico (kg)")).toBeNull();
    type("Distanza", "10km");
    fireEvent.blur(screen.getByLabelText("Distanza"));
    expect(screen.getByLabelText("Distanza")).toHaveValue("10 km");
    click("Dettagli");
    fireEvent.keyDown(screen.getByLabelText("Tipo dell'esercizio 1"), { key: "Enter" });
    expect((await screen.findAllByRole("option")).map((o) => o.textContent)).toEqual(["Forza", "A tempo o distanza"]);
    fireEvent.click(screen.getByRole("option", { name: "A tempo o distanza" }));
    click("Salva");
    await waitFor(() => expect(writes("insert", "workout_templates")).toHaveLength(1));
    const saved = writes("insert")[0].args[0] as { blocks: { id?: string; exercises: object[] }[] };
    expect(saved).toMatchObject({
      title: "10 km", sport: "running",
      blocks: [{ exercises: [{ exercise_name: "Lento", kind: "time", sets: 1, distance_m: 10000 }] }],
    });
    expect(JSON.stringify(saved)).not.toMatch(/"id"|start_date/);
  });

  it("assegna a più atleti; se uno fallisce si riprova solo con quello", async () => {
    open("/app/coach/modelli", ["coach"], {
      sports, workout_templates: [template], workout_plans: [{ id: "id" }],
      athlete_assignments: [linked("coaching"), { ...linked("coaching"), id: "x", athlete_id: "rotto", athlete: { full_name: "Bruno" } }],
    });
    fireEvent.click(await screen.findByRole("button", { name: "Assegna" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "Alice" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Bruno" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Attiva subito/ }));
    type("Inizio", "2027-01-01");
    click("Assegna (2)");
    await screen.findByText(/Non assegnata a: Bruno/);
    const saves = writes("rpc", "save_workout_plan");
    expect(saves.map((c) => (c.args[0] as { _athlete_id: string })._athlete_id)).toEqual(["ath", "rotto"]);
    expect(saves[0].args[0]).toMatchObject({
      _plan: { title: "Base 10 km", sport: "running", start_date: "2027-01-01", blocks: [{ exercises: [{ distance_m: 400 }] }] },
    });
    expect(writes("update", "workout_plans")).toHaveLength(1);
    screen.getByRole("button", { name: "Assegna (1)" });
    expect(screen.getByRole("checkbox", { name: "Alice" })).not.toBeChecked();
  });

  it("il coach parte da un modello o ne salva uno dalla scheda, senza gli id", async () => {
    open("/app/coach/schede?atleta=ath", ["coach"], {
      sports, athlete_assignments: [linked("coaching")], workout_plans: [workout("draft")], workout_templates: [template],
    });
    fireEvent.click(await screen.findByRole("button", { name: "Salva come modello" }));
    await waitFor(() => expect(writes("insert", "workout_templates")).toHaveLength(1));
    const values = writes("insert")[0].args[0] as object;
    expect(Object.keys(values).sort()).toEqual(["blocks", "description", "sport", "title"]);
    expect(JSON.stringify(values)).not.toContain('"id"');

    click("Da modello");
    fireEvent.click(await screen.findByRole("button", { name: /Base 10 km/ }));
    await screen.findByText("Nuova scheda da modello");
    click("Salva bozza");
    await waitFor(() => expect(writes("rpc", "save_workout_plan")).toHaveLength(1));
    expect(writes("rpc")[0].args[0]).toMatchObject({
      _athlete_id: "ath", _plan: { id: null, title: "Base 10 km", blocks: [{ id: null, exercises: [{ id: null, distance_m: 400 }] }] },
    });
  });

  it("l'atleta registra distanza e tempo; non ha i modelli", async () => {
    const run = workout("active");
    open("/app/atleta/schede", ["atleta"], {
      workout_plans: [{ ...run, athlete_id: "me", blocks: [{ ...run.blocks[0], exercises: [{ ...repeats, id: "e1", position: 0 }] }] }],
    });
    await screen.findByText("2 x 400 m");
    expect(screen.queryByLabelText("Serie 1, ripetizioni")).toBeNull();
    expect(screen.queryByRole("button", { name: /modello/i })).toBeNull();
    type("Serie 1, tempo in minuti e secondi", "1:44"); // la distanza è quella prevista
    type("Serie 2, distanza", "300");
    fireEvent.blur(screen.getByLabelText("Serie 2, distanza"));
    expect(screen.getByLabelText("Serie 2, distanza")).toHaveValue("300 m");
    click("Salva serie");
    await waitFor(() => expect(writes("upsert", "workout_set_logs")).toHaveLength(1));
    expect(writes("upsert")[0].args[0]).toMatchObject([{ set_number: 1, reps: null, load_kg: null, distance_m: 400, duration_s: 104 }, { distance_m: 300, duration_s: null }]);
  });
});

describe("fase 8: note private e diario alimentare", () => {
  const meal = (over = {}) => ({
    id: "f1", athlete_id: "me", entry_date: today, meal_type: "lunch", description: "Riso e pollo",
    kcal: 600, protein_g: 40, carbs_g: null, fat_g: null, ...over,
  });

  it("l'atleta annota un pasto di oggi e vede totale e obiettivo", async () => {
    open("/app/atleta/diario", ["atleta"], {
      food_diary_entries: [meal(), meal({ id: "f2", meal_type: "breakfast", description: "Latte", kcal: null, protein_g: 8 })],
      nutrition_plans: [{ ...diet("active"), athlete_id: "me" }],
    });
    await screen.findByText("600 kcal, P 48 g");
    screen.getByText("1 pasto senza calorie");
    await screen.findByText(/Obiettivo: 2\.?200 kcal/);
    const meals = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(meals.findIndex((t) => t?.includes("Latte"))).toBeLessThan(meals.findIndex((t) => t?.includes("Riso")));
    expect(screen.getByRole("button", { name: "Giorno successivo" })).toBeDisabled();

    click("Aggiungi pasto");
    click("Salva pasto");
    await screen.findByText("Scrivi cosa hai mangiato.");
    type("Cosa hai mangiato", " Yogurt ");
    type("Calorie", "150");
    click("Salva pasto");
    await waitFor(() => expect(writes("insert", "food_diary_entries")).toHaveLength(1));
    expect(writes("insert")[0].args[0]).toEqual({
      athlete_id: "me", entry_date: today, meal_type: "breakfast", description: "Yogurt",
      kcal: 150, protein_g: null, carbs_g: null, fat_g: null,
    });
  });

  it("il coach legge il diario della settimana senza poterlo modificare", async () => {
    open("/app/coach/atleti/ath", ["coach"], {
      athlete_assignments: [linked("coaching")], food_diary_entries: [meal({ athlete_id: "ath" })],
    });
    await openTab(/Diario alimentare/);
    await screen.findByText("Riso e pollo");
    const names = within(screen.getByRole("tabpanel")).getAllByRole("button").map((b) => b.getAttribute("aria-label"));
    expect(names).toEqual(["Settimana precedente", "Settimana successiva"]);
  });

  it.each([
    ["coach", "/app/coach", "coaching", "coaching_notes"],
    ["nutrizionista", "/app/nutrizione", "nutrition", "nutrition_notes"],
  ])("note private del %s: aggiunge, modifica ed elimina", async (role, base, kind, table) => {
    open(`${base}/atleti/ath`, [role], {
      athlete_assignments: [linked(kind)],
      [table]: [{ id: "n1", athlete_id: "ath", content: "Ginocchio delicato", created_at: "2026-12-01T08:00:00Z" }],
    });
    await openTab(/Note private/);
    await screen.findByText("Ginocchio delicato");
    expect(screen.getByRole("button", { name: "Aggiungi nota" })).toBeDisabled();
    type("Nuova nota", "Preferisce la mattina");
    click("Aggiungi nota");
    await waitFor(() => expect(writes("insert", table)[0]?.args).toEqual([{ athlete_id: "ath", content: "Preferisce la mattina" }]));
    click("Modifica");
    type(/^Nota del/, "Ginocchio a posto");
    click("Salva nota");
    await waitFor(() => expect(writes("update", table)[0]?.args).toEqual([{ content: "Ginocchio a posto" }]));
    fireEvent.click(await screen.findByRole("button", { name: "Elimina" }));
    expect(writes("delete")).toHaveLength(0);
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Elimina" }));
    await waitFor(() => expect(writes("delete", table)[0]?.filters).toEqual([["eq", "id", "n1"]]));
  });
});

describe("fase 9: agenda e notifiche", () => {
  const me = { ...workout("active"), id: "w1", athlete_id: "me", owner: "athlete", title: "Forza" };
  const planned = (over = {}) => ({
    id: "p1", athlete_id: "me", plan_id: "w1", block_id: "b1", day: today, notes: null,
    plan: { title: "Forza", status: "active" }, block: { title: "Giorno A" }, ...over,
  });
  const visit = (over = {}) => ({
    id: "ap", professional_id: "me", athlete_id: "ath", title: "Check mensile", starts_at: new Date(Date.now() + 36e5).toISOString(),
    duration_min: 60, place: null, notes: null, cancelled_at: null, athlete: { full_name: "Alice" }, professional: { full_name: "Carl" }, ...over,
  });
  afterEach(() => { db.rpc = {}; });

  it("senza coach l'atleta programma la settimana e gestisce il singolo giorno", async () => {
    db.rpc.i_have_a_coach = false;
    open("/app/atleta/calendario", ["atleta"], { planned_workouts: [planned()], workout_plans: [me] });
    const day = within(await screen.findByRole("region", { name: "Eventi del giorno" }));
    await day.findByText("Forza - Giorno A");
    day.getByText("Da fare oggi");
    await day.findByText("Squat");
    fireEvent.click(await day.findByRole("button", { name: "Togli" }));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Togli" }));
    await waitFor(() => expect(writes("delete", "planned_workouts")[0].filters).toEqual([["eq", "id", "p1"]]));

    click("Programma la settimana");
    await screen.findByRole("combobox", { name: "Lunedì" });
    click("Programma");
    await screen.findByText(/Scegli almeno un giorno/);
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Lunedì" }), { key: "Enter" });
    fireEvent.keyDown(await screen.findByRole("option", { name: "Giorno A" }), { key: "Enter" });
    click("Programma");
    await waitFor(() => expect(writes("rpc", "schedule_workouts")).toHaveLength(1));
    const args = writes("rpc", "schedule_workouts")[0].args[0] as { _items: { day: string; block_id: string }[] };
    expect(args).toMatchObject({ _athlete_id: "me", _plan_id: "w1", _from: today });
    expect(args._items).toHaveLength(4);
    expect(args._items.every((i) => i.block_id === "b1" && new Date(`${i.day}T00:00:00Z`).getUTCDay() === 1)).toBe(true);
  });

  it("con un coach l'atleta vede scheda e giorni ma non li modifica", async () => {
    db.rpc.i_have_a_coach = true;
    open("/app/atleta/calendario", ["atleta"], { planned_workouts: [planned()], workout_plans: [me] });
    await screen.findByText(/li decide il tuo coach/);
    const day = within(screen.getByRole("region", { name: "Eventi del giorno" }));
    await day.findByText("Squat");
    expect(day.getByRole("link", { name: "Registra allenamento" })).toHaveAttribute("href", "/app/atleta/schede");
    expect(screen.queryByRole("button", { name: /Programma|Togli|Modifica|Aggiungi|Nuovo appuntamento/ })).toBeNull();
  });

  it("dashboard atleta: l'allenamento di oggi e i prossimi sette giorni", async () => {
    open("/app/atleta", ["atleta"], {
      workout_plans: [me], planned_workouts: [planned()], appointments: [visit({ athlete_id: "me", professional_id: "pro", cancelled_at: "2026-12-01T08:00:00Z" })],
    });
    const week = within(await screen.findByRole("list", { name: "Prossimi 7 giorni" }));
    expect(screen.getByRole("link", { name: "Inizia l'allenamento" })).toHaveAttribute("href", "/app/atleta/schede");
    expect(week.getAllByRole("listitem")).toHaveLength(7);
    expect(week.getByRole("link", { name: /: Forza - Giorno A$/ })).toHaveAttribute("href", `/app/atleta/calendario?giorno=${today}`);
    expect(week.getAllByRole("link", { name: /niente in programma/ })).toHaveLength(6);
    expect(week.queryByRole("link", { name: /Check mensile/ })).toBeNull();
  });

  it("i giorni di oggi di una scheda archiviata non compaiono", async () => {
    db.rpc.i_have_a_coach = true;
    open("/app/atleta/calendario", ["atleta"], { planned_workouts: [planned({ plan: { title: "Vecchia", status: "archived" } })] });
    await screen.findByText("Nessun evento.");
  });

  it("il nutrizionista legge i giorni e crea appuntamenti", async () => {
    open("/app/nutrizione/calendario?atleta=ath", ["nutrizionista"], {
      athlete_assignments: [linked("nutrition")], planned_workouts: [planned({ athlete_id: "ath" })],
    });
    await screen.findByText((_, el) => el?.tagName === "P" && el.textContent === "Alice: Forza - Giorno A");
    expect(screen.queryByRole("button", { name: /Programma|Togli|Aggiungi/ })).toBeNull();
    click("Nuovo appuntamento");
    click("Salva appuntamento");
    await screen.findByText("Scrivi un titolo.");
    type("Titolo", " Visita ");
    type("Giorno", "2099-03-10");
    type("Ora", "10:30");
    click("Salva appuntamento");
    await waitFor(() => expect(writes("insert", "appointments")).toHaveLength(1));
    expect(writes("insert", "appointments")[0].args[0]).toEqual({
      athlete_id: "ath", title: "Visita", starts_at: new Date("2099-03-10T10:30:00").toISOString(),
      duration_min: 60, place: null, notes: null,
    });
  });

  it("l'atleta annulla un appuntamento ma non lo modifica", async () => {
    const a = visit({ athlete_id: "me", professional_id: "pro" });
    open(`/app/atleta/calendario?giorno=${toDay(new Date(a.starts_at))}`, ["atleta"], { appointments: [a] });
    const day = within(await screen.findByRole("region", { name: "Eventi del giorno" }));
    await day.findByText(/con Carl/);
    expect(day.queryByRole("button", { name: "Modifica" })).toBeNull();
    fireEvent.click(day.getByRole("button", { name: "Annulla appuntamento" }));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Annulla appuntamento" }));
    await waitFor(() => expect(writes("rpc", "cancel_appointment")[0].args[0]).toEqual({ _id: "ap" }));
  });

  it("notifiche: link giusti, segnate come lette alla chiusura", async () => {
    const note = (id: string, kind: string, over = {}) => ({
      id, user_id: "me", kind, detail: null, event_at: null, created_at: "2026-12-16T08:00:00Z", read_at: null, actor: { full_name: "Carl" }, ...over,
    });
    open("/app/atleta/team", ["atleta"], {
      notifications: [
        note("1", "appointment.created", { detail: "Check", event_at: "2027-01-20T10:00:00Z" }),
        note("2", "workout.activated", { detail: "Forza", read_at: "2026-12-16T09:00:00Z" }),
      ],
    });
    fireEvent.click(await screen.findByRole("button", { name: "Notifiche: 1 da leggere" }));
    expect(await screen.findByRole("link", { name: /Nuova scheda di allenamento/ })).toHaveAttribute("href", "/app/atleta/schede");
    expect(writes("update", "notifications")).toHaveLength(0);
    const link = screen.getByRole("link", { name: /Nuovo appuntamento \(nuova\)/ });
    expect(link).toHaveAttribute("href", "/app/atleta/calendario?giorno=2027-01-20");
    fireEvent.click(link);
    await waitFor(() => expect(writes("update", "notifications")).toHaveLength(1));
    expect(writes("update", "notifications")[0].filters).toContainEqual(["lte", "created_at", "2026-12-16T08:00:00Z"]);
    await screen.findByText("Mercoledì 20 gennaio");
  });
});

describe("volume, progressi e recupero", () => {
  const mine = { athlete_assignments: [{ ...linked("coaching"), athlete_id: "me" }], workout_plans: [{ ...workout("active"), athlete_id: "me" }] };
  const set = (over: object) => ({
    id: "s", athlete_id: "me", workout_exercise_id: "e1", exercise_name: "Squat", log_date: today, set_number: 1,
    reps: 5, load_kg: 100, distance_m: null, duration_s: null, ...over,
  });

  it("il coach vede volume e durata mentre scrive e corregge il muscolo", async () => {
    open("/app/coach/atleti/ath", ["coach"], { workout_plans: [workout("active")], athlete_assignments: [linked("coaching")] });
    await openTab(/^Allenamento$/);
    fireEvent.click(await screen.findByRole("button", { name: "Modifica" }));
    const dialog = within(await screen.findByRole("dialog"));
    const volume = () => dialog.getByRole("region", { name: "Serie settimanali per muscolo" });
    expect(volume()).toHaveTextContent("Quadricipiti 2Glutei 1");
    dialog.getByText("Durata stimata: circa 5 min");
    type("Serie", "10");
    expect(volume()).toHaveTextContent("Quadricipiti 10Glutei 5");
    dialog.getByText("Durata stimata: circa 20 min");
    click("Dettagli");
    type("Muscolo principale dell'esercizio 1", "Glutei");
    expect(volume()).toHaveTextContent("Glutei 10");
    expect(volume()).not.toHaveTextContent("Quadricipiti");
    click("Salva");
    await waitFor(() => expect(writes("rpc", "save_workout_plan")).toHaveLength(1));
    expect(writes("rpc", "save_workout_plan")[0].args).toMatchObject([
      { _plan: { blocks: [{ exercises: [{ sets: 10, muscle: "Glutei", secondary_muscles: [] }] }] } },
    ]);
  });

  it("l'atleta avvia il recupero previsto, lo allunga e lo chiude", async () => {
    open("/app/atleta/schede", ["atleta"], mine);
    fireEvent.click(await screen.findByRole("button", { name: "Avvia recupero, Squat" }));
    const timer = within(screen.getByRole("region", { name: "Timer di recupero" }));
    expect(timer.getByRole("timer")).toHaveTextContent("2:00");
    click("+15 sec");
    await waitFor(() => expect(timer.getByRole("timer")).toHaveTextContent(/2:1[45]/));
    click("Chiudi");
    expect(screen.queryByRole("region", { name: "Timer di recupero" })).toBeNull();
  });

  it("salvando una serie migliore compare il record", async () => {
    open("/app/atleta/schede", ["atleta"], { ...mine, workout_set_logs: [set({ log_date: "2026-01-10" })] });
    await screen.findByLabelText("Serie 1, ripetizioni");
    type("Serie 1, ripetizioni", "5");
    type("Serie 1, carico in kg", "105");
    click("Salva serie");
    expect((await screen.findAllByText("Nuovo record personale!")).length).toBeGreaterThan(0);
  });

  it("progressi: serie fatte su previste e andamento dell'esercizio", async () => {
    open("/app/atleta/progressi", ["atleta"], {
      ...mine, workout_set_logs: [set({ id: "a" }), set({ id: "b", log_date: "2026-01-10", load_kg: 90, reps: 1 })],
    });
    const list = await screen.findByRole("list", { name: "Serie per muscolo" });
    expect(within(list).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Quadricipiti1 di 2", "Glutei0,5 di 1"]);
    screen.getByText("116,7 kg", { selector: "dd" });
    type("Dato da mostrare", "load");
    screen.getByText("100 kg", { selector: "dd" });
    click("Settimana precedente");
    await screen.findByText("Nessuna serie in questa settimana.");
  });
});

describe("il mio sport", () => {
  const sports = [{ id: "running", name: "Running", default_kind: "time" }, { id: "tennis", name: "Tennis", default_kind: "load" }];
  const run5k = (id: string, value: number, created_by = "me") => ({ id, athlete_id: created_by === "me" ? "me" : "ath", test: "run-5k", test_date: "2026-01-10", value, created_by });
  const session = { id: "s1", athlete_id: "me", sport: "tennis", session_date: today, is_match: true, duration_min: 90, rpe: 7, distance_m: null, notes: "6-4 6-3" };

  it("propone i test dello sport della scheda, salva un primato e calcola i ritmi", async () => {
    open("/app/atleta/sport", ["atleta"], { sports, workout_plans: [{ ...workout("active"), athlete_id: "me", sport: "running" }], performance_tests: [run5k("a", 1500)] });
    await screen.findByRole("heading", { name: "Ritmi di corsa" });
    expect(screen.getByLabelText("Sport")).toHaveValue("running");
    type("Risultato (min:sec)", "24");
    click("Registra");
    expect(writes("insert", "performance_tests")).toHaveLength(0); // 24 secondi per 5 km
    type("Risultato (min:sec)", "24:00");
    click("Registra");
    expect((await screen.findAllByText("Nuovo primato!")).length).toBeGreaterThan(0);
    expect(writes("insert", "performance_tests")[0].args[0]).toEqual({ athlete_id: "me", test: "run-5k", test_date: today, value: 1440 });
  });

  it("registra una partita e ne mostra il carico", async () => {
    open("/app/atleta/sport", ["atleta"], { sports, sport_sessions: [session] });
    await screen.findByText("Tennis, gara o partita");
    expect(screen.getByLabelText("Sport")).toHaveValue("tennis"); // dall'ultima seduta
    screen.getByText("630", { selector: "dd" });
    click("Registra seduta");
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.queryByLabelText(/Distanza/)).toBeNull();
    type("Tipo", "match");
    type("Durata (minuti)", "75");
    click("Salva seduta");
    expect(writes("insert", "sport_sessions")).toHaveLength(0); // manca la fatica
    type("Quanto è stata dura?", "8");
    click("Salva seduta");
    await waitFor(() => expect(writes("insert", "sport_sessions")).toHaveLength(1));
    expect(writes("insert", "sport_sessions")[0].args[0]).toEqual({
      athlete_id: "me", sport: "tennis", session_date: today, is_match: true, duration_min: 75, rpe: 8, distance_m: null, notes: null,
    });
  });

  it("il timer parte dai valori dello sport e si interrompe", async () => {
    open("/app/atleta/sport", ["atleta"], { sports });
    fireEvent.click(await screen.findByRole("button", { name: "1:00/1:00 x 10" }));
    click("Avvia timer");
    const timer = within(screen.getByRole("region", { name: "Timer in corso" }));
    timer.getByText("Preparati");
    timer.getByText(/Giro 1 di 10, mancano 19:10/);
    click("Pausa");
    click("Riprendi");
    click("Interrompi");
    screen.getByRole("button", { name: "Avvia timer" });
  });

  it("il coach registra test ma non sedute; il nutrizionista legge soltanto", async () => {
    const tables = { sports, athlete_assignments: [linked("coaching")], performance_tests: [run5k("a", 1500, "ath"), { ...run5k("b", 1450, "ath"), created_by: "me" }] };
    open("/app/coach/atleti/ath", ["coach"], tables);
    await openTab(/^Sport$/);
    await screen.findByRole("heading", { name: "Test e primati" });
    expect(screen.queryByRole("button", { name: "Registra seduta" })).toBeNull();
    screen.getByRole("button", { name: "Registra" });
    expect(screen.getAllByRole("button", { name: /Elimina risultato/ })).toHaveLength(1); // solo il proprio
    cleanup();
    open("/app/nutrizione/atleti/ath", ["nutrizionista"], { ...tables, athlete_assignments: [linked("nutrition")] });
    await openTab(/^Sport/);
    await screen.findByRole("heading", { name: "Test e primati" });
    expect(screen.queryByRole("button", { name: /Registra|Elimina|Avvia/ })).toBeNull();
  });

  it("la libreria propone gli esercizi dello sport, già compilati", async () => {
    open("/app/coach/atleti/ath", ["coach"], { sports, workout_plans: [{ ...workout("active"), sport: "running" }], athlete_assignments: [linked("coaching")] });
    await openTab(/^Allenamento$/);
    fireEvent.click(await screen.findByRole("button", { name: "Modifica" }));
    click(/Dalla libreria/);
    await screen.findByRole("heading", { name: "Running" });
    fireEvent.click(screen.getByLabelText("Ripetute 400 m"));
    click("Aggiungi (1)");
    click("Salva");
    await waitFor(() => expect(writes("rpc", "save_workout_plan")).toHaveLength(1));
    const { _plan } = writes("rpc", "save_workout_plan")[0].args[0] as { _plan: { blocks: { exercises: object[] }[] } };
    expect(_plan.blocks[0].exercises.at(-1)).toMatchObject({ exercise_name: "Ripetute 400 m", kind: "time", sets: 10, distance_m: 400, rest_seconds: 75 });
  });
});

describe("editor della scheda", () => {
  const coach = (tables = {}) => open("/app/coach/schede?atleta=ath", ["coach"], { athlete_assignments: [linked("coaching")], ...tables });
  const saved = () => writes("rpc", "save_workout_plan").map((c) => c.args[0] as { _athlete_id: string; _plan: { title: string; blocks: { id: string | null; title: string; exercises: Record<string, unknown>[] }[] } });
  const addWithEnter = (text: string) => {
    type("Aggiungi esercizio", text);
    fireEvent.keyDown(screen.getByLabelText("Aggiungi esercizio"), { key: "Enter" });
  };
  const steps = () => within(screen.getByRole("navigation", { name: "Passi" }));

  it("dai giorni agli esercizi, poi salva e attiva in un colpo solo", async () => {
    coach();
    fireEvent.click(await screen.findByRole("button", { name: "Nuova scheda" }));
    expect(steps().getByRole("button", { name: "Impostazioni" })).toHaveAttribute("aria-current", "step");
    expect((screen.getByLabelText("Titolo") as HTMLInputElement).value).toMatch(/^Scheda del /);
    click("Avanti");
    click("2 giorni");
    click("Avanti");
    const summary = within(screen.getByRole("complementary", { name: "Riepilogo della scheda" }));
    summary.getByText("Giorno 2: nessun esercizio.");
    addWithEnter("leg curl");
    addWithEnter("plank");
    summary.getByText(/^2 esercizi, /);
    click("Duplica giorno");
    expect(screen.getByRole("heading", { name: "Giorno 3" })).toBeInTheDocument();
    expect(summary.getByRole("region", { name: "Serie settimanali per muscolo" })).toHaveTextContent("Femorali 6 in 2 giorni");
    click("Avanti");
    expect(screen.getAllByText("Leg curl")).toHaveLength(2);
    db.tables.workout_plans = [{ id: "id" }]; // la scheda appena creata
    click("Salva e attiva");
    await waitFor(() => expect(writes("update", "workout_plans")[0]?.args).toEqual([{ status: "active" }]));
    expect(saved()).toHaveLength(1);
    expect(saved()[0]._plan.blocks.map((b) => [b.id, b.title, b.exercises.length])).toEqual([[null, "Giorno 1", 2], [null, "Giorno 2", 0], [null, "Giorno 3", 2]]);
    expect(saved()[0]._plan.blocks[0].exercises).toMatchObject([{ kind: "load", sets: 3, reps: "8-10" }, { kind: "time", duration_s: 30 }]);
    expect(Object.keys(localStorage).filter((k) => k.startsWith("movera:bozza:"))).toEqual([]);
  });

  it("chiudendo tiene la bozza; riaprendo si riprende o si scarta", async () => {
    coach({ workout_plans: [workout("draft")] });
    fireEvent.click(await screen.findByRole("button", { name: "Modifica" }));
    type("Ripetizioni", "7");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    const ask = within(await screen.findByRole("alertdialog"));
    fireEvent.click(ask.getByRole("button", { name: "Chiudi e tieni la bozza" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(saved()).toHaveLength(0);

    click("Modifica");
    await screen.findByText("Hai una bozza non salvata");
    click("Riprendi la bozza");
    expect(await screen.findByLabelText("Ripetizioni")).toHaveValue("7");
    click("Annulla modifica"); // torna alla versione salvata
    expect(screen.getByLabelText("Ripetizioni")).toHaveValue("5");
    click("Ripristina modifica");
    click("Close");
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Scarta le modifiche" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    click("Modifica");
    expect(await screen.findByLabelText("Ripetizioni")).toHaveValue("5");
    click("Close"); // niente da salvare: si chiude senza domande
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("tastiera: duplica, riordina e annulla; l'id resta all'originale", async () => {
    coach({ workout_plans: [workout("draft")] });
    fireEvent.click(await screen.findByRole("button", { name: "Modifica" }));
    const reps = screen.getByLabelText("Ripetizioni");
    fireEvent.keyDown(reps, { key: "Enter" });
    expect(screen.getByLabelText("Aggiungi esercizio")).toHaveFocus();
    fireEvent.keyDown(reps, { key: "d", ctrlKey: true });
    expect(screen.getAllByLabelText("Ripetizioni")).toHaveLength(2);
    fireEvent.keyDown(reps, { key: "z", ctrlKey: true });
    expect(screen.getAllByLabelText("Ripetizioni")).toHaveLength(1);
    addWithEnter("leg curl");
    fireEvent.keyDown(screen.getByRole("button", { name: /^Riordina Leg curl/ }), { key: "ArrowUp" });
    expect(screen.getByLabelText("Esercizio 1")).toHaveValue("Leg curl");
    click("Salva bozza");
    await waitFor(() => expect(saved()).toHaveLength(1));
    expect(saved()[0]._plan.blocks[0].exercises.map((e) => [e.id, e.exercise_name])).toEqual([[null, "Leg curl"], ["e1", "Squat"]]);
  });

  it("trascinando la maniglia l'esercizio cambia posto al rilascio", async () => {
    coach({ workout_plans: [workout("draft")] });
    fireEvent.click(await screen.findByRole("button", { name: "Modifica" }));
    addWithEnter("leg curl");
    const rows = within(screen.getByRole("list", { name: /^Esercizi di/ })).getAllByRole("listitem", { name: /^\d\. / });
    rows.forEach((row, i) => (row.getBoundingClientRect = () => ({ top: i * 100, height: 100 }) as DOMRect));
    // jsdom non conosce PointerEvent: basta un evento del mouse con lo stesso nome.
    const pointer = (target: EventTarget, name: string, clientY: number) => fireEvent(target as Element, new MouseEvent(name, { bubbles: true, cancelable: true, clientY, button: 0 }));
    pointer(screen.getByRole("button", { name: /^Riordina Squat/ }), "pointerdown", 50);
    pointer(window, "pointermove", 180);
    expect(screen.getByLabelText("Esercizio 1")).toHaveValue("Squat");
    pointer(window, "pointerup", 180);
    expect(screen.getByLabelText("Esercizio 1")).toHaveValue("Leg curl");
  });

  it("un errore blocca il salvataggio, si vede sulla riga e porta al campo", async () => {
    coach({ workout_plans: [workout("draft")] });
    fireEvent.click(await screen.findByRole("button", { name: "Modifica" }));
    type("Serie", "0");
    screen.getByText(/Da correggere: Serie: inserisci un valore tra 1 e 50/);
    click("Riepilogo");
    click("Salva bozza");
    expect(saved()).toHaveLength(0);
    await waitFor(() => expect(screen.getByLabelText("Serie")).toHaveFocus());
    type("Serie", "3");
    click("Dettagli");
    type("Recupero", "2 ore");
    type("RPE", "12");
    click("Dettagli"); // resta aperto finché c'è un errore dentro
    expect(screen.getByLabelText("RPE")).toHaveAttribute("aria-invalid", "true");
    type("RPE", "8");
    click("Salva bozza");
    await waitFor(() => expect(saved()).toHaveLength(1));
  });

  it("copia giorni da un modello e duplica la scheda, sempre senza id", async () => {
    const template = { id: "t1", title: "Base", description: null, sport: null, blocks: [{ title: "Spinta", notes: null, exercises: workout("draft").blocks[0].exercises }] };
    coach({ workout_plans: [workout("draft")], workout_templates: [template] });
    fireEvent.click(await screen.findByRole("button", { name: "Duplica" }));
    click("Giorni");
    click("Copia giorni");
    fireEvent.click(await screen.findByRole("button", { name: /^Base/ }));
    expect(screen.getByLabelText("Nome del giorno 2")).toHaveValue("Spinta");
    click("Salva bozza");
    await waitFor(() => expect(saved()).toHaveLength(1));
    const { _plan } = saved()[0];
    expect(_plan).toMatchObject({ id: null, title: "Scheda draft (copia)" });
    expect(_plan.blocks.flatMap((b) => [b.id, ...b.exercises.map((e) => e.id)])).toEqual([null, null, null, null]);
  });

  it("l'atleta scrive i carichi nelle proprie schede, senza i modelli; quelle del coach non si toccano", async () => {
    open("/app/atleta/schede", ["atleta"], { workout_plans: [{ ...workout("active"), athlete_id: "me" }] });
    await screen.findByText("Scheda active");
    expect(screen.queryByRole("button", { name: /^(Modifica|Duplica|Salva come modello|Da modello)$/ })).toBeNull();
    click("Nuova scheda");
    click("Esercizi");
    addWithEnter("leg curl");
    type("Carico (kg)", "40");
    click("Giorni");
    click("Copia giorni");
    const dialog = within(screen.getByRole("dialog", { name: "Copia giorni" }));
    await dialog.findByRole("region", { name: "Le tue schede" });
    expect(dialog.queryByRole("region", { name: "Modelli" })).toBeNull();
    fireEvent.click(dialog.getByRole("button", { name: "Close" }));
    click("Salva bozza");
    await waitFor(() => expect(saved()).toHaveLength(1));
    expect(saved()[0]).toMatchObject({ _athlete_id: "me", _plan: { blocks: [{ exercises: [{ load_kg: 40 }] }] } });
  });

  it("uscendo dall'account le bozze spariscono dal dispositivo", async () => {
    localStorage.setItem("movera:bozza:me:scheda:w-draft", "{}");
    coach();
    fireEvent.click(await screen.findByRole("button", { name: /^(Esci|Logout)$/ }));
    await waitFor(() => expect(localStorage.getItem("movera:bozza:me:scheda:w-draft")).toBeNull());
  });
});

describe("pagina iniziale", () => {
  it("cambia sport in tutta la pagina", async () => {
    open("/", []);
    within(await screen.findByRole("list", { name: "Settimana di Bodybuilding" })).getByText("Petto e tricipiti");
    fireEvent.click(within(screen.getByRole("group", { name: "Sport della settimana d'esempio" })).getByRole("button", { name: "Hyrox" }));
    const week = within(screen.getByRole("list", { name: "Settimana di Hyrox" }));
    expect(week.getAllByRole("listitem")).toHaveLength(7);
    week.getByText("Simulazione, 4 stazioni");
    expect(screen.getByRole("link", { name: "Inizia la prova" })).toHaveAttribute("href", "/auth");
    screen.getByText("149 €");
  });
});

describe("primi passi e omonimi", () => {
  const link = (id: string, email: string) => ({
    id: `l-${id}`, professional_id: "me", assignment_type: "coaching", status: "active", initiated_by: "professional",
    athlete_id: id, invited_email: email, created_at: "2026-12-01T10:00:00Z", athlete: { full_name: "Marco Rossi" },
  });

  it("il coach nuovo vede i tre passi, li può nascondere e restano nascosti", async () => {
    open("/app/coach", ["coach"]);
    const box = await screen.findByRole("region", { name: "Inizia in 5 minuti" });
    within(box).getByText("0 di 3 passi completati");
    expect(within(box).getByRole("link", { name: "Crea un modello" })).toHaveAttribute("href", "/app/coach/modelli");
    fireEvent.click(within(box).getByRole("button", { name: "Nascondi" }));
    expect(screen.queryByRole("region", { name: "Inizia in 5 minuti" })).toBeNull();
    cleanup();
    open("/app/coach", ["coach"]);
    await screen.findByText("Non hai ancora atleti collegati.");
    expect(screen.queryByRole("region", { name: "Inizia in 5 minuti" })).toBeNull();
  });
  it("l'avanzamento viene dai dati; a lista completa sparisce", async () => {
    const tables = { workout_templates: [{ id: "t", created_by: "me" }], athlete_assignments: [link("a1", "m1@x.it")] };
    open("/app/coach", ["coach"], tables);
    await screen.findByText("2 di 3 passi completati");
    cleanup();
    open("/app/coach", ["coach"], { ...tables, workout_plans: [{ id: "p", athlete_id: "a1", created_by: "me", title: "A", status: "active" }] });
    await screen.findByText("Atleti attivi");
    expect(screen.queryByRole("region", { name: "Inizia in 5 minuti" })).toBeNull();
  });
  it("l'atleta accetta l'invito dalla dashboard", async () => {
    open("/app/atleta", ["atleta"], {
      athlete_assignments: [{ id: "i1", athlete_id: "me", status: "pending", initiated_by: "professional", assignment_type: "coaching", created_at: "2026-12-01T10:00:00Z", professional: { full_name: "Lara" } }],
    });
    fireEvent.click(await screen.findByRole("button", { name: "Accetta" }));
    await waitFor(() => expect(writes("update", "athlete_assignments")[0]?.args).toEqual([{ status: "active" }]));
  });
  it("due atleti con lo stesso nome si distinguono dall'email", async () => {
    open("/app/coach/atleti", ["coach"], { athlete_assignments: [link("a1", "m1@x.it"), link("a2", "m2@x.it")] });
    expect((await screen.findByText("Marco Rossi (m1@x.it)")).closest("a")).toHaveAttribute("href", "/app/coach/atleti/a1");
    expect(screen.getByText("Marco Rossi (m2@x.it)").closest("a")).toHaveAttribute("href", "/app/coach/atleti/a2");
  });
});

describe("admin: elimina un account", () => {
  const created_at = "2026-12-01T10:00:00Z";
  const tables = {
    profiles: [
      { id: "me", full_name: "Io", created_at }, { id: "u2", full_name: "Carlo", created_at }, { id: "u3", full_name: "Altra Admin", created_at },
    ],
    user_roles: [
      { id: "1", user_id: "me", role: "admin" }, { id: "2", user_id: "u2", role: "coach" }, { id: "3", user_id: "u3", role: "admin" },
    ],
  };
  afterEach(() => void delete db.rpc.admin_account_summary);

  it("solo dopo aver scritto l'email; né se stessi né un altro admin", async () => {
    db.rpc.admin_account_summary = { email: "carlo@x.it", athletes: 2, professionals: 0, subscription: true };
    open("/app/admin", [], tables);
    const trigger = await screen.findByRole("button", { name: "Elimina l'account di Carlo" });
    expect(screen.queryByRole("button", { name: /^Elimina l'account di (Io|Altra)/ })).toBeNull();
    fireEvent.click(trigger);
    await screen.findByText(/Gli atleti seguiti \(2\)/);
    screen.getByText(/L'abbonamento si chiude subito/);
    const confirm = screen.getByRole("button", { name: "Elimina per sempre" });
    type(/Per confermare scrivi/, "altro@x.it");
    expect(confirm).toBeDisabled();
    type(/Per confermare scrivi/, "Carlo@x.it");
    fireEvent.click(confirm);
    await waitFor(() => expect(writes("invoke", "delete-account")[0]?.args).toEqual([{ user_id: "u2" }]));
    await screen.findByText("Account eliminato");
  });
});

describe("app interna: allenamento di oggi, elenco atleti, scheda nell'indirizzo", () => {
  const two = () => {
    const plan = workout("active");
    const [squat] = plan.blocks[0].exercises;
    return {
      ...plan, athlete_id: "me",
      blocks: [
        { ...plan.blocks[0], exercises: [squat, { ...squat, id: "e2", position: 1, exercise_name: "Panca" }] },
        { id: "b2", position: 1, title: "Giorno B", notes: null, exercises: [{ ...squat, id: "e3", exercise_name: "Stacco" }] },
      ],
    };
  };

  it("salvate tutte le serie si apre il prossimo esercizio; cambiando giorno non si perde ciò che è scritto", async () => {
    open("/app/atleta/schede", ["atleta"], { workout_plans: [two()] });
    const squat = await screen.findByRole("button", { name: /Squat/, expanded: true });
    const panca = screen.getByRole("button", { name: /Panca/, expanded: false });
    const form = within(screen.getByRole("form", { name: "Serie di Squat" }));
    const reps = (n: number) => form.getByLabelText(`Serie ${n}, ripetizioni`);
    fireEvent.change(reps(1), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Giorno B" }));
    fireEvent.click(screen.getByRole("button", { name: "Giorno A" }));
    expect(reps(1)).toHaveValue("5");
    fireEvent.click(form.getByRole("button", { name: "Salva serie" }));
    await waitFor(() => expect(writes("upsert", "workout_set_logs")).toHaveLength(1));
    expect(squat).toHaveAttribute("aria-expanded", "true"); // ne manca una
    fireEvent.change(reps(2), { target: { value: "5" } });
    await waitFor(() => expect(form.getByRole("button", { name: "Salva serie" })).toBeEnabled());
    fireEvent.click(form.getByRole("button", { name: "Salva serie" }));
    await waitFor(() => expect(panca).toHaveAttribute("aria-expanded", "true"));
    expect(squat).toHaveAttribute("aria-expanded", "false");
  });

  it("elenco atleti: scheda attiva e segnalazioni accanto al nome", async () => {
    open("/app/coach/atleti", ["coach"], {
      athlete_assignments: [linked("coaching")],
      workout_plans: [workout("active")],
      check_ins: [{ athlete_id: "ath", checkin_date: today, weight_kg: 70, sleep_hours: 4, sleep_quality: 5, energy_level: 7, soreness_level: 2, steps: null }],
    });
    const row = await screen.findByRole("link", { name: /Alice/ });
    await waitFor(() => expect(row).toHaveTextContent("Scheda active"));
    expect(row).toHaveTextContent("Poco sonno: 4 ore");
    expect(row).toHaveTextContent("70 kg");
  });

  it("la scheda dell'atleta scelta nell'indirizzo si riapre; una sconosciuta porta alla prima", async () => {
    open("/app/coach/atleti/ath?scheda=note", ["coach"], { athlete_assignments: [linked("coaching")] });
    expect(await screen.findByRole("tab", { name: "Note private" })).toHaveAttribute("aria-selected", "true");
    cleanup();
    open("/app/coach/atleti/ath?scheda=anamnesi", ["coach"], { athlete_assignments: [linked("coaching")] });
    expect(await screen.findByRole("tab", { name: "Panoramica" })).toHaveAttribute("aria-selected", "true");
  });
});

describe("programma e marchio", () => {
  const link = { id: "l1", status: "active", assignment_type: "coaching", athlete_id: "a1", professional_id: "me", athlete: { full_name: "Giulia Prova" } };
  const exercise = { id: "e1", position: 0, exercise_name: "Panca piana", kind: "load", sets: 4, reps: "8", load_kg: null, distance_m: null, duration_s: null, rest: null, rest_seconds: null, rpe: null, techniques: [], technique_note: null, continues: false, video_url: null, video_path: null, notes: null, muscle: null, secondary_muscles: null };
  const plan = (athlete_id: string) => ({
    id: "p1", athlete_id, title: "Spinta", description: null, status: "active", owner: "professional", sport: null, start_date: null, end_date: null,
    blocks: [{ id: "b1", position: 0, title: "Giorno A", notes: null, exercises: [exercise] }],
  });
  const cycle = (athlete_id: string) => ({
    id: "c1", athlete_id, title: "Massa", goal: null, start_date: mondayOf(today),
    mesocycles: [{ id: "m1", title: "Scarico", phase: "scarico", plan_id: "p1", note: "Tieni margine", weeks: [{ volume: 50, rpe: 6 }] }],
  });

  it("il coach crea un macrociclo con la scheda attiva già collegata", async () => {
    open("/app/coach/atleti/a1?scheda=programma", ["coach"], { athlete_assignments: [link], workout_plans: [plan("a1")] });
    fireEvent.click(await screen.findByRole("button", { name: "Nuovo macrociclo" }, { timeout: 15000 }));
    click("Salva macrociclo");
    expect(screen.getByRole("alert")).toHaveTextContent("Dai un titolo");
    type("Titolo", "Massa invernale");
    type("Accumulo, settimana 1: Serie, %", "70");
    click("Salva macrociclo");
    await waitFor(() => expect(writes("insert", "macrocycles")).toHaveLength(1));
    const saved = writes("insert", "macrocycles")[0].args[0] as { mesocycles: { plan_id: string; weeks: unknown[] }[] };
    expect(saved).toMatchObject({ athlete_id: "a1", title: "Massa invernale", start_date: mondayOf(today) });
    expect(saved.mesocycles.map((m) => [m.plan_id, m.weeks.length])).toEqual([["p1", 4], ["p1", 3], ["p1", 1]]);
    expect(saved.mesocycles[0].weeks[0]).toEqual({ volume: 70, rpe: 7 });
  }, 30000);

  it("il nutrizionista legge il programma ma non lo cambia", async () => {
    open("/app/nutrizione/atleti/a1?scheda=programma", ["nutrizionista"], {
      athlete_assignments: [{ ...link, assignment_type: "nutrition" }], workout_plans: [plan("a1")], macrocycles: [cycle("a1")],
    });
    expect(await screen.findByRole("heading", { name: "Massa" }, { timeout: 15000 })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Nuovo macrociclo" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Modifica" })).toBeNull();
    expect(await screen.findByRole("row", { name: /Petto/ })).toHaveTextContent("2");
  }, 30000);

  it("l'atleta trova le serie già ridotte, il nome del coach e i suoi colori", async () => {
    open("/app/atleta/schede", ["atleta"], {
      athlete_assignments: [{ ...link, athlete_id: "me", professional_id: "co" }], workout_plans: [plan("me")], macrocycles: [cycle("me")],
      professional_brands: [{ user_id: "co", name: "Studio Forza", color: "#d61f1f", logo_path: null }],
    });
    expect(await screen.findByText("2 x 8, RPE 6", {}, { timeout: 15000 })).toBeInTheDocument();
    expect(screen.getByText("Scarico, settimana 1 di 1")).toBeInTheDocument();
    expect(screen.getAllByText("Studio Forza").length).toBeGreaterThan(0);
    expect(document.documentElement.style.getPropertyValue("--primary")).toMatch(/^0 /);
    cleanup();
    expect(document.documentElement.style.getPropertyValue("--primary")).toBe("");
  }, 30000);

  it("il coach decide come contare le serie", async () => {
    open("/app/coach/atleti/a1?scheda=programma", ["coach"], { athlete_assignments: [link], workout_plans: [plan("a1")] });
    fireEvent.click(await screen.findByRole("button", { name: "Conteggio serie" }, { timeout: 15000 }));
    fireEvent.click(screen.getByLabelText(/Solo il muscolo principale/));
    type("Petto: serie minime", "10");
    click("Salva conteggio");
    expect(screen.getByRole("alert")).toHaveTextContent("Petto: scrivi un minimo e un massimo");
    type("Petto: serie massime", "20");
    click("Salva conteggio");
    await waitFor(() => expect(writes("upsert", "volume_settings")[0]?.args[0]).toEqual({ user_id: "me", secondary: 0, muscles: {}, targets: { Petto: [10, 20] } }));
  }, 30000);

  it("il professionista salva nome e colore e carica il logo", async () => {
    open("/app/coach/marchio", ["coach"], {});
    type(await screen.findByLabelText("Nome", {}, { timeout: 15000 }).then(() => "Nome"), "Studio Forza");
    type("Colore", "#ffee00");
    expect(screen.getByText(/lo usiamo un po' più scuro/)).toBeInTheDocument();
    click("Salva marchio");
    await waitFor(() => expect(writes("upsert", "professional_brands")[0]?.args[0]).toEqual({ user_id: "me", name: "Studio Forza", color: "#ffee00" }));
    fireEvent.change(screen.getByLabelText("Scegli il logo"), { target: { files: [new File(["x"], "l.png", { type: "image/png" })] } });
    await waitFor(() => expect(writes("upsert", "professional_brands")[1]?.args[0]).toEqual({ user_id: "me", logo_path: expect.stringMatching(/^me\/logo-\d+$/) }));
  }, 30000);
});

describe("PDF di schede e piani", () => {
  afterEach(() => vi.restoreAllMocks());
  it("l'atleta scarica la scheda del coach con un clic", async () => {
    const make = vi.fn((_: Blob) => "blob:x");
    Object.assign(URL, { createObjectURL: make, revokeObjectURL: () => {} });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    open("/app/atleta/schede", ["atleta"], {
      profiles: [{ id: "me", full_name: "Giulia Prova" }],
      workout_plans: [{ id: "p1", athlete_id: "me", created_by: "co", title: "Spinta", description: null, status: "active", owner: "professional", sport: null, start_date: null, end_date: null, blocks: [{ id: "b1", position: 0, title: "Giorno A", notes: null, exercises: [] }] }],
    });
    fireEvent.click(await screen.findByRole("button", { name: "Scarica PDF" }, { timeout: 15000 }));
    await waitFor(() => expect(make).toHaveBeenCalledTimes(1));
    expect(make.mock.calls[0][0].type).toBe("application/pdf");
  }, 30000);
});

describe("questionari", () => {
  const link = { id: "l1", status: "active", assignment_type: "coaching", athlete_id: "a1", professional_id: "me", athlete: { full_name: "Giulia Prova" } };
  const item = (over: object = {}) => ({
    id: "q1", athlete_id: "a1", professional_id: "me", type: "coaching", title: "Ingresso", intro: null, created_at: "2026-12-20T10:00:00Z", submitted_at: null, answers: {},
    professional: { full_name: "Carla Coach" },
    questions: [
      { id: "s", kind: "section", label: "Salute", help: null, required: false, options: [], unit: null, detail: null },
      { id: "inf", kind: "yesno", label: "Hai infortuni?", help: null, required: true, options: [], unit: null, detail: "Quali?" },
      { id: "obi", kind: "choice", label: "Obiettivo", help: null, required: false, options: ["Forza", "Massa"], unit: null, detail: null },
    ],
    ...over,
  });
  const radio = async (group: RegExp, name: string) => fireEvent.click(within(await screen.findByRole("radiogroup", { name: group }, { timeout: 15000 })).getByRole("radio", { name }));

  it("il coach manda l'anamnesi pronta a un atleta", async () => {
    open("/app/coach/questionari", ["coach"], { athlete_assignments: [link] });
    fireEvent.click(await screen.findByRole("button", { name: "Invia" }, { timeout: 15000 }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "Giulia Prova" }));
    click("Invia questionario");
    await waitFor(() => expect(writes("insert", "questionnaires")).toHaveLength(1));
    expect(writes("insert", "questionnaires")[0].args[0]).toMatchObject({ athlete_id: "a1", type: "coaching", title: "Anamnesi sportiva" });
  }, 30000);

  it("il nutrizionista personalizza quella pronta e la salva come propria", async () => {
    open("/app/nutrizione/questionari", ["nutrizionista"], {});
    fireEvent.click(await screen.findByRole("button", { name: "Personalizza" }, { timeout: 15000 }));
    click(/Hai allergie alimentari/);
    type("Domanda", "Sei allergico a qualcosa?");
    click("Aggiungi domanda");
    click("Salva questionario");
    expect(screen.getByRole("alert")).toHaveTextContent("Scrivi il testo");
    type("Domanda", "Fai colazione?");
    click("Salva questionario");
    await waitFor(() => expect(writes("insert", "questionnaire_templates")).toHaveLength(1));
    const saved = writes("insert", "questionnaire_templates")[0].args[0] as { type: string; questions: { label: string }[] };
    expect(saved.type).toBe("nutrition");
    expect(saved.questions.map((x) => x.label)).toEqual(expect.arrayContaining(["Sei allergico a qualcosa?", "Fai colazione?"]));
  }, 30000);

  it("l'atleta compila: prima l'obbligatoria, poi l'invio", async () => {
    open("/app/atleta/questionari/q1", ["atleta"], { questionnaires: [item({ athlete_id: "me", professional_id: "co" })] });
    await radio(/Obiettivo/, "Massa");
    click("Invia risposte");
    expect(screen.getByRole("alert")).toHaveTextContent("Una risposta da completare");
    expect(writes("rpc", "submit_questionnaire")).toHaveLength(0);
    await radio(/Hai infortuni/, "Sì");
    type("Quali?", "Ginocchio destro");
    click("Invia risposte");
    await waitFor(() => expect(writes("rpc", "submit_questionnaire")).toHaveLength(1));
    expect(writes("rpc", "submit_questionnaire")[0].args[0]).toEqual({ _id: "q1", _answers: { obi: "Massa", inf: { yes: true, detail: "Ginocchio destro" } } });
  }, 30000);

  it("uscendo a metà le risposte si ritrovano", async () => {
    const tables = { questionnaires: [item({ athlete_id: "me", professional_id: "co" })] };
    open("/app/atleta/questionari/q1", ["atleta"], tables);
    await radio(/Obiettivo/, "Forza");
    cleanup();
    open("/app/atleta/questionari/q1", ["atleta"], tables);
    expect(await screen.findByText(/da dove eri rimasto/, {}, { timeout: 15000 })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Forza" })).toBeChecked();
  }, 30000);

  it("riporta le risposte già date solo tra questionari dello stesso ruolo", async () => {
    const done = { athlete_id: "me", submitted_at: "2026-12-01T10:00:00Z" };
    open("/app/atleta/questionari/q1", ["atleta"], {
      questionnaires: [
        item({ athlete_id: "me" }),
        item({ ...done, id: "q2", answers: { obi: "Massa" } }),
        item({ ...done, id: "q3", type: "nutrition", answers: { inf: { yes: true, detail: "Ginocchio" } } }),
      ],
    });
    expect(await screen.findByRole("radio", { name: "Massa" }, { timeout: 15000 })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Sì" })).not.toBeChecked();
  }, 30000);

  it("nella home l'atleta vede cosa gli manca da compilare", async () => {
    open("/app/atleta", ["atleta"], { questionnaires: [item({ athlete_id: "me", professional_id: "co" })] });
    expect(await screen.findByRole("link", { name: "Compila Ingresso" }, { timeout: 15000 })).toHaveAttribute("href", expect.stringContaining("/app/atleta/questionari/q1"));
  }, 30000);

  it("il coach legge le risposte nella scheda dell'atleta e ritira solo quelli in attesa", async () => {
    open("/app/coach/atleti/a1?scheda=questionari", ["coach"], {
      athlete_assignments: [link],
      questionnaires: [item({ submitted_at: "2026-12-21T10:00:00Z", answers: { inf: { yes: true, detail: "Ginocchio" } } }), item({ id: "q2", title: "Secondo" })],
    });
    expect(await screen.findByText("Sì. Ginocchio", {}, { timeout: 15000 })).toBeInTheDocument();
    expect(screen.getByText("Nessuna risposta")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Ritira" })).toHaveLength(1);
  }, 30000);
});

describe("pagamenti atleta-coach", () => {
  const future = new Date(Date.now() + 20 * 864e5).toISOString();
  const past = new Date(Date.now() - 20 * 864e5).toISOString();
  const pack = { id: "k1", professional_id: "me", type: "coaching", title: "Trimestre", description: "Scheda e check", amount_cents: 24000, period_unit: "month", period_count: 3, renews: false };
  const purchase = (over: object = {}) => ({
    ...pack, id: "p1", athlete_id: "ath", package_id: "k1", renews: true, status: "active", paid_at: past, paid_until: future,
    cancel_at_period_end: false, stripe_customer_id: "cus", ...over,
  });
  const row = (over: object = {}) => ({ athlete_id: "ath", type: "coaching", name: "Anna", linked: true, paid_until: null, access: null, blocked: false, ...over });
  const account = { user_id: "me", stripe_account_id: "acct", charges_enabled: true, details_submitted: true, on_unpaid: "notify" };
  afterEach(() => {
    delete db.rpc.my_athlete_payments;
    delete db.rpc.my_blocks;
  });

  it("coach: senza conto lo collega, e intanto crea un pacchetto di durata personalizzata", async () => {
    db.rpc.my_athlete_payments = [];
    open("/app/coach/pagamenti", ["coach"]);
    fireEvent.click(await screen.findByRole("button", { name: "Collega Stripe" }));
    await waitFor(() => expect(writes("invoke", "payments")[0]?.args).toEqual([{ action: "connect", area: "coach" }]));
    click("Nuovo pacchetto");
    click("Salva pacchetto");
    expect(screen.getByText("Scrivi un nome.")).toBeInTheDocument();
    expect(writes("insert")).toHaveLength(0);
    type("Nome", "Preparazione gara");
    type(/Prezzo totale/, "149,90");
    fireEvent.click(screen.getByRole("radio", { name: "Personalizzata" }));
    type("Quanto dura", "10");
    fireEvent.click(screen.getByRole("radio", { name: /Finisce/ }));
    click("Salva pacchetto");
    await waitFor(() => expect(writes("insert", "athlete_packages")[0]?.args).toEqual([
      { type: "coaching", title: "Preparazione gara", description: null, amount_cents: 14990, period_unit: "week", period_count: 10, renews: false },
    ]));
  });

  it("coach: decide lui se chi non paga va bloccato, e disdice un rinnovo", async () => {
    db.rpc.my_athlete_payments = [row(), row({ athlete_id: "b", name: "Bruno" }), row({ athlete_id: "n", name: "Nora", type: "nutrition" })];
    open("/app/coach/pagamenti", ["coach"], { payment_accounts: [account], athlete_packages: [pack], athlete_purchases: [purchase({ professional_id: "me" })] });
    const anna = await screen.findByRole("listitem", { name: "Anna" });
    within(anna).getByText("In regola");
    expect(within(screen.getByRole("listitem", { name: "Bruno" })).getByText(/Nessun pacchetto/)).toBeInTheDocument();
    expect(screen.queryByText("Nora")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /Blocca le tue schede/ }));
    await waitFor(() => expect(writes("update", "payment_accounts")[0]?.args).toEqual([{ on_unpaid: "block" }]));
    fireEvent.click(within(anna).getByRole("button", { name: "Disdici rinnovo" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Disdici rinnovo" }));
    await waitFor(() => expect(writes("invoke", "payments").at(-1)?.args).toEqual([{ action: "cancel", purchase: "p1" }]));
  });

  const team = [{ id: "a1", status: "active", assignment_type: "coaching", professional_id: "me", athlete_id: "me", initiated_by: "professional", created_at: past, professional: { full_name: "Carla" } }];
  it("atleta: compra un pacchetto; il prezzo non parte dal browser", async () => {
    db.rpc.my_blocks = [];
    open("/app/atleta/pagamenti", ["atleta"], { athlete_assignments: team, athlete_packages: [pack] });
    fireEvent.click(await screen.findByRole("button", { name: "Compra Trimestre" }));
    screen.getByText(/240 € per 3 mesi/);
    await waitFor(() => expect(writes("invoke", "payments")[0]?.args).toEqual([{ action: "buy", package: "k1" }]));
  });
  it("atleta: tornando dal pagamento lo si controlla una volta sola", async () => {
    db.rpc.my_blocks = [];
    open("/app/atleta/pagamenti?acquisto=p1", ["atleta"], { athlete_assignments: team, athlete_purchases: [purchase({ athlete_id: "me" })] });
    expect(await screen.findByText("Pagamento ricevuto. Grazie!")).toBeInTheDocument();
    await waitFor(() => expect(writes("invoke", "payments").map((c) => c.args[0])).toEqual([{ action: "confirm", purchase: "p1" }]));
  });
  it("atleta: se il coach lo blocca sa perché e dove andare", async () => {
    db.rpc.my_blocks = [{ professional_id: "c", type: "coaching", name: "Carla" }];
    open("/app/atleta/schede", ["atleta"], { athlete_assignments: team });
    expect(await screen.findByText(/ha sospeso/)).toHaveTextContent("Carla ha sospeso le tue schede");
    expect(screen.getByRole("link", { name: "Vai ai pagamenti" })).toHaveAttribute("href", "/app/atleta/pagamenti");
  });
});
