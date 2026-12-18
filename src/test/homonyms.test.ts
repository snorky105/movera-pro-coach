import { describe, expect, it } from "vitest";
import { distinguish } from "@/lib/homonyms";

const p = (id: string, name: string, email: string | null = null, since: string | null = null) => ({ id, name, email, since });
const names = (...people: ReturnType<typeof p>[]) => distinguish(people).map((x) => x.name);

describe("omonimi", () => {
  it("chi ha un nome unico resta com'è", () => {
    expect(names(p("1", "Anna", "a@x.it"), p("2", "Bea", "b@x.it"))).toEqual(["Anna", "Bea"]);
  });
  it("mostra l'email, ignorando maiuscole e spazi", () => {
    expect(names(p("1", "Marco Rossi", "m1@x.it"), p("2", " marco  rossi", "m2@x.it"))).toEqual([
      "Marco Rossi (m1@x.it)", " marco  rossi (m2@x.it)",
    ]);
  });
  it("senza email usa la data del collegamento, e il codice se coincide", () => {
    expect(names(p("1", "Al", null, "2026-12-01T10:00:00Z"), p("2", "Al", "al@x.it"))[0]).toMatch(/^Al \(collegato dal .*2026\)$/);
    const same = names(p("aaaa1111", "Al", null, "2026-12-01T10:00:00Z"), p("bbbb2222", "Al", null, "2026-12-01T11:00:00Z"));
    expect(same[0]).toContain("codice aaaa");
    expect(same[1]).toContain("codice bbbb");
  });
});
