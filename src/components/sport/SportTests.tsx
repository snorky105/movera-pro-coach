import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { HistoryChart } from "@/components/HistoryChart";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { useToday } from "@/hooks/useToday";
import { formatDate } from "@/lib/dates";
import { addTest, deleteTest, testsKey, type TestResult } from "@/lib/sportData";
import { bestOf, formatTest, GRADES, isBetter, readTest, resultsOf, testOf, type TestId } from "@/lib/sportTests";
import { cn } from "@/lib/utils";

/** Test dello sport: si sceglie una voce per registrare un risultato e vederne l'andamento. */
export function SportTests({ athleteId, own, canEdit, tests, results }: {
  athleteId: string;
  own: boolean;
  canEdit: boolean;
  tests: TestId[];
  results: TestResult[];
}) {
  const [picked, setPicked] = useState<TestId>(tests[0]);
  return (
    <Card className="p-6 border-border/60">
      <h2 className="font-display text-xl font-bold">Test e primati</h2>
      <p className="text-sm text-muted-foreground mt-0.5 mb-5">
        Scegli un test per {canEdit ? "registrare un risultato e " : ""}vedere l'andamento.
      </p>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <ul className="divide-y divide-border/60">
          {tests.map((id) => {
            const best = bestOf(results, id);
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-pressed={picked === id}
                  onClick={() => setPicked(id)}
                  className={cn(
                    "flex w-full items-baseline justify-between gap-4 rounded-md px-3 py-2.5 text-left text-sm hover:bg-muted",
                    picked === id && "bg-primary-soft",
                  )}
                >
                  <span>{testOf(id).label}</span>
                  <span className="shrink-0 font-medium tabular-nums">{best ? formatTest(id, best.value) : "-"}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <TestDetail key={picked} id={picked} athleteId={athleteId} own={own} canEdit={canEdit} results={results} />
      </div>
    </Card>
  );
}

function TestDetail({ id, athleteId, own, canEdit, results }: {
  id: TestId;
  athleteId: string;
  own: boolean;
  canEdit: boolean;
  results: TestResult[];
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const today = useToday();
  const [date, setDate] = useState(today);
  const [text, setText] = useState("");
  const test = testOf(id);
  const history = resultsOf(results, id);
  const best = bestOf(results, id);
  const refresh = () => queryClient.invalidateQueries({ queryKey: testsKey(athleteId) });

  const save = useMutation({
    mutationFn: (value: number) => addTest(athleteId, id, date, value),
    onSuccess: (_, value) => {
      const record = !test.reference && best && isBetter(id, value, best.value);
      toast({ title: record ? "Nuovo primato!" : "Risultato salvato", description: `${test.label}: ${formatTest(id, value)}` });
      setText("");
    },
    onError: (e) => toast({ title: "Risultato non salvato", description: e.message, variant: "destructive" }),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: deleteTest,
    onError: (e) => toast({ title: "Risultato non eliminato", description: e.message, variant: "destructive" }),
    onSettled: refresh,
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const { value, error } = readTest(id, text);
    const problem = !date || date > today ? "Scegli una data non futura." : error;
    if (problem) {
      toast({ title: "Controlla i dati", description: problem, variant: "destructive" });
      return;
    }
    save.mutate(value!);
  };

  return (
    <section aria-label={test.label} className="min-w-0 space-y-4">
      <div>
        <h3 className="font-display text-lg font-bold">{test.label}</h3>
        {(test.how || test.lower) && (
          <p className="text-sm text-muted-foreground">{[test.how, test.lower && "Più basso è, meglio è."].filter(Boolean).join(" ")}</p>
        )}
      </div>
      {canEdit && (
        <form onSubmit={submit} noValidate className="flex flex-wrap items-end gap-3">
          {test.unit === "grade" ? (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium">Risultato</span>
              <select
                className="block h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={text}
                onChange={(e) => setText(e.target.value)}
              >
                <option value="">Scegli</option>
                {GRADES.map((g, i) => <option key={g} value={i + 1}>{g}</option>)}
              </select>
            </label>
          ) : (
            <Field
              className="w-36"
              label={test.unit === "time" ? "Risultato (min:sec)" : `Risultato (${formatTest(id, 1).slice(2)})`}
              // Un valore plausibile mostra il formato: "30:00" per i 5 km.
              placeholder={test.unit === "time" ? formatTest(id, Math.round(Math.sqrt(test.min * test.max))).replace(" s", "") : undefined}
              autoComplete="off"
              value={text}
              onChange={setText}
            />
          )}
          <Field className="w-40" label="Data" type="date" max={today} value={date} onChange={setDate} />
          <Button type="submit" disabled={save.isPending}>{save.isPending ? "Salvataggio..." : "Registra"}</Button>
        </form>
      )}
      {history.length > 1 && (
        <HistoryChart
          points={history.map((r) => ({ day: r.test_date, value: r.value }))}
          label={test.label}
          format={(v) => formatTest(id, v)}
          axis={test.unit === "time" || test.unit === "grade" ? (v) => formatTest(id, v) : undefined}
          decimals={test.unit !== "grade"}
          empty=""
          list={false}
        />
      )}
      {history.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nessun risultato.</p>
      ) : (
        <ul aria-label="Risultati" className="max-h-60 overflow-auto divide-y divide-border/60 text-sm">
          {[...history].reverse().map((r) => (
            <li key={r.id} className="flex min-h-11 items-center gap-4 pr-2 tabular-nums">
              <span className="flex-1">{formatDate(r.test_date)}</span>
              <span className={cn(r.id === best?.id && "font-bold")}>
                {formatTest(id, r.value)}{r.id === best?.id && !test.reference && " (primato)"}
              </span>
              {canEdit && (own || r.created_by === user?.id) && (
                <ConfirmButton
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={`Elimina risultato del ${formatDate(r.test_date)}`}
                  disabled={remove.isPending}
                  title="Eliminare questo risultato?"
                  description="Verrà eliminato definitivamente."
                  confirmLabel="Elimina"
                  onConfirm={() => remove.mutate(r.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </ConfirmButton>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
