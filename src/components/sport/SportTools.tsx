import { useState } from "react";
import { Card } from "@/components/ui/card";
import type { SportConfig } from "@/lib/sports";
import { runTool, type Latest, type Sex } from "@/lib/zones";

/** Zone e calcoli dello sport, dagli ultimi test registrati. */
export function SportTools({ config, latest, weight }: { config: SportConfig; latest: Latest; weight: number | null }) {
  const [sex, setSex] = useState<Sex>("m");
  if (!config.tools.length) return null;
  const results = config.tools.map((id) => ({ id, ...runTool(id, { tests: config.tests, latest, weight, sex }) }));
  return (
    <Card className="p-6 border-border/60">
      <h2 className="font-display text-xl font-bold">Zone e calcoli</h2>
      <p className="text-sm text-muted-foreground mt-0.5 mb-5">Si aggiornano con l'ultimo risultato di ogni test. Sono stime, non prescrizioni.</p>
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
        {results.map((r) => (
          <section key={r.id} aria-label={r.title} className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-medium">{r.title}</h3>
              {r.usesSex && (
                <select
                  aria-label="Categoria per il punteggio"
                  className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                  value={sex}
                  onChange={(e) => setSex(e.target.value as Sex)}
                >
                  <option value="m">Uomini</option>
                  <option value="f">Donne</option>
                </select>
              )}
            </div>
            {r.missing ? (
              <p className="text-sm text-muted-foreground">{r.missing}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm tabular-nums">
                  {r.head && (
                    <thead>
                      <tr className="border-b border-border text-xs text-muted-foreground">
                        {r.head.map((h, i) => (
                          <th key={i} scope="col" className={`py-1.5 font-medium ${i ? "pl-4 text-right" : "text-left"}`}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody className="divide-y divide-border/60">
                    {r.rows?.map(([name, ...cells]) => (
                      <tr key={name}>
                        <th scope="row" className="py-1.5 text-left font-normal">{name}</th>
                        {cells.map((c, i) => <td key={i} className="py-1.5 pl-4 text-right font-medium">{c}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {r.note && <p className="mt-2 text-xs text-muted-foreground">{r.note}</p>}
          </section>
        ))}
      </div>
    </Card>
  );
}
