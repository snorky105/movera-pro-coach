import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import Landing from "@/pages/Landing";
import { OFF_DAY, ON_DAY, dietTotals, foodName } from "@/components/landing/diet";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
afterEach(cleanup);

const show = () => render(<MemoryRouter><Landing /></MemoryRouter>);

describe("pagina iniziale", () => {
  it("usa per gli alimenti i valori del catalogo", () => {
    const [sql] = Object.values(
      import.meta.glob<string>("/supabase/migrations/*_food_catalog.sql", { query: "?raw", import: "default", eager: true }),
    );
    const rows = [...sql.matchAll(
      /\('\d+', '((?:[^']|'')+)', '[^']+', '[^']+', ([\d.]+), ([\d.]+), ([\d.]+), ([\d.]+)/g,
    )].map((m) => ({ name: m[1].replace(/''/g, "'").replace(/, crud[oaie]$/, ""), values: m.slice(2, 6).map(Number) }));
    for (const day of [ON_DAY, OFF_DAY])
      for (const { food } of day.meals.flatMap((m) => m.items)) {
        const row = rows.find((r) => r.name === foodName(food));
        expect(row, foodName(food)).toBeDefined();
        const one = dietTotals({ name: "", meals: [{ name: "", items: [{ food, grams: 1000 }] }] });
        [one.kcal, one.protein, one.carbs, one.fat].forEach((v, i) => expect(v).toBeCloseTo(row!.values[i] * 10, 5));
      }
  });

  it("passa da ON a OFF nei giorni di riposo e mostra la spesa", () => {
    show();
    expect(screen.getByRole("heading", { name: "Lunedì, giornata ON" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Mercoledì/ }));
    expect(screen.getByRole("heading", { name: "Mercoledì, giornata OFF" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Spesa" }));
    expect(screen.getByRole("heading", { name: "Spesa da lunedì a domenica" })).toBeTruthy();
  });

  it("descrive solo la schermata in primo piano", () => {
    show();
    expect(screen.getByRole("img", { name: /La giornata di Giulia/ })).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Dieta" })[0]);
    expect(screen.queryByRole("img", { name: /La giornata di Giulia/ })).toBeNull();
    expect(screen.getByRole("img", { name: /Il piano alimentare di Giulia/ })).toBeTruthy();
  });

  it("aggiorna le segnalazioni quando cambia il check-in", () => {
    show();
    const list = screen.getByRole("heading", { name: "Da controllare (3)" }).parentElement!;
    expect(within(list).getByText("Fatica alta: 8/10")).toBeTruthy();
    fireEvent.change(screen.getByRole("slider", { name: /Fatica/ }), { target: { value: "4" } });
    expect(within(list).queryByText(/Fatica alta/)).toBeNull();
    expect(within(list).getByRole("heading", { name: "Da controllare (2)" })).toBeTruthy();
  });
});
