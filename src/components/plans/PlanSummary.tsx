import { useState } from "react";
import { AlertCircle, ChevronDown, Lightbulb } from "lucide-react";
import { VolumeSummary } from "@/components/plans/VolumeSummary";
import { Button } from "@/components/ui/button";
import { formatMinutes, sessionMinutes } from "@/lib/training";
import { countExercises, draftExercises, type BlockForm, type Issue } from "@/lib/workoutForm";

/** Volume, esercizi e durata mentre si scrive. Sul telefono si apre a richiesta. */
export function PlanSummary({ blocks, issues, onOpen, onIssue }: {
  blocks: BlockForm[];
  issues: Issue[];
  onOpen: (blockKey: string) => void;
  onIssue: (issue: Issue) => void;
}) {
  const [open, setOpen] = useState(false);
  const drafts = blocks.map((b) => ({ exercises: draftExercises(b) }));
  const total = blocks.reduce((n, b) => n + b.exercises.length, 0);
  // Prima gli errori: impediscono di salvare.
  const listed = [...issues.filter((i) => i.level === "error"), ...issues.filter((i) => i.level === "tip")];
  return (
    <aside aria-label="Riepilogo della scheda" className="order-first border-b border-border/60 pb-3 lg:order-none lg:border-b-0 lg:border-l lg:pb-0 lg:pl-6">
      <Button
        type="button"
        variant="ghost"
        className="w-full justify-between px-0 lg:hidden"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {blocks.length} {blocks.length === 1 ? "giorno" : "giorni"}, {countExercises(total)}
        {listed.length > 0 && `, ${listed.length} da guardare`}
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </Button>
      <div className={`space-y-5 lg:sticky lg:top-0 lg:block ${open ? "" : "hidden"}`}>
        <ul aria-label="Giorni in breve" className="divide-y divide-border/60 text-sm">
          {blocks.map((b, i) => {
            const minutes = sessionMinutes(drafts[i].exercises);
            return (
              <li key={b.key}>
                <button
                  type="button"
                  className="flex w-full flex-wrap justify-between gap-x-3 rounded-sm py-2 text-left hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => onOpen(b.key)}
                >
                  <span className="font-medium">{b.title.trim() || `Giorno ${i + 1}`}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {countExercises(b.exercises.length)}{minutes !== null && `, ${formatMinutes(minutes)}`}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <VolumeSummary blocks={drafts} />
        {listed.length > 0 && (
          <section aria-label="Da guardare">
            <h3 className="mb-1 text-sm font-medium">Da guardare</h3>
            <ul className="text-sm">
              {listed.map((i, n) => (
                <li key={n}>
                  <button
                    type="button"
                    className="flex w-full items-start gap-2 rounded-sm py-1 text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => onIssue(i)}
                  >
                    {i.level === "error" ? (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-label="Errore" />
                    ) : (
                      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-label="Suggerimento" />
                    )}
                    {i.message}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </aside>
  );
}
