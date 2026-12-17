import { useEffect, useState } from "react";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useWakeLock } from "@/hooks/useWakeLock";
import { toast } from "@/hooks/use-toast";
import { formatDuration } from "@/lib/effort";
import { phaseAt, PREPARE, totalSeconds, type Interval, type Phase } from "@/lib/interval";
import { parseNumber, rangeError } from "@/lib/numbers";
import { alarm, unlockAudio } from "@/lib/rest";
import { parseClock } from "@/lib/sportTests";

const NAMES: Record<Phase["name"], string> = { prepare: "Preparati", work: "Lavoro", rest: "Recupero", done: "Finito!" };

type Form = { work: string; rest: string; rounds: string };
const toForm = (i: Interval): Form => ({ work: formatDuration(i.work), rest: formatDuration(i.rest), rounds: String(i.rounds) });

export function IntervalTimer({ timers }: { timers: Interval[] }) {
  const [form, setForm] = useState(() => toForm(timers[0]));
  const [running, setRunning] = useState<Interval | null>(null);

  const start = () => {
    const work = parseClock(form.work);
    const rest = parseClock(form.rest) ?? 0;
    const rounds = parseNumber(form.rounds);
    const problem =
      work === null || rounds === null
        ? "Inserisci la durata del lavoro e il numero di giri."
        : !(work >= 1 && work <= 7200) || !(rest >= 0 && rest <= 3600)
          ? "Controlla le durate: scrivi i secondi (30) oppure minuti e secondi (1:30)."
          : rangeError([[rounds, { label: "Giri", min: 1, max: 99, integer: true }]]);
    if (problem) {
      toast({ title: "Controlla il timer", description: problem, variant: "destructive" });
      return;
    }
    unlockAudio();
    setRunning({ label: "", work: work!, rest, rounds: rounds! });
  };

  return (
    <Card className="p-6 border-border/60">
      <h2 className="font-display text-xl font-bold">Timer a intervalli</h2>
      <p className="text-sm text-muted-foreground mt-0.5 mb-5">Suona a ogni cambio. Tieni lo schermo acceso.</p>
      {running ? (
        <Running interval={running} onClose={() => setRunning(null)} />
      ) : (
        <>
          <div className="flex flex-wrap gap-2 mb-5">
            {timers.map((t) => (
              <Button key={t.label} size="sm" variant="outline" onClick={() => setForm(toForm(t))}>{t.label}</Button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-3 max-w-md">
            <Field label="Lavoro" placeholder="0:30" value={form.work} onChange={(work) => setForm({ ...form, work })} />
            <Field label="Recupero" placeholder="0:15" value={form.rest} onChange={(rest) => setForm({ ...form, rest })} />
            <Field label="Giri" inputMode="numeric" value={form.rounds} onChange={(rounds) => setForm({ ...form, rounds })} />
          </div>
          <Button className="mt-4" onClick={start}>Avvia timer</Button>
        </>
      )}
    </Card>
  );
}

function Running({ interval, onClose }: { interval: Interval; onClose: () => void }) {
  // Si basa sull'ora di avvio: resta giusto anche se la pagina si addormenta.
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  const [now, setNow] = useState(startedAt);
  const elapsed = Math.max(0, ((pausedAt ?? now) - startedAt) / 1000);
  const phase = phaseAt(interval, elapsed);
  const done = phase.name === "done";
  const active = pausedAt === null && !done;
  useWakeLock(active);

  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [active]);

  useEffect(() => {
    if (phase.name !== "prepare") alarm(phase.name === "done" ? 3 : phase.name === "work" ? 2 : 1);
  }, [phase.name, phase.round]);

  const resume = () => {
    const at = Date.now();
    setStartedAt(startedAt + at - pausedAt!);
    setNow(at);
    setPausedAt(null);
  };
  const total = PREPARE + totalSeconds(interval);

  return (
    <section
      aria-label="Timer in corso"
      className={`rounded-lg px-6 py-8 text-center ${phase.name === "work" ? "bg-primary text-primary-foreground" : "bg-muted"}`}
    >
      <p role="status" className="font-display text-xl font-bold">{NAMES[phase.name]}</p>
      <p role="timer" className="font-display text-7xl font-bold tabular-nums my-3">{formatDuration(Math.ceil(phase.left))}</p>
      <p className="text-sm">
        Giro {phase.round} di {interval.rounds}, mancano {formatDuration(Math.max(0, Math.ceil(total - elapsed)))} in tutto
      </p>
      <div className="mt-5 flex justify-center gap-3">
        {!done && (
          <Button variant="secondary" onClick={pausedAt === null ? () => setPausedAt(Date.now()) : resume}>
            {pausedAt === null ? "Pausa" : "Riprendi"}
          </Button>
        )}
        <Button variant="secondary" onClick={onClose}>{done ? "Chiudi" : "Interrompi"}</Button>
      </div>
    </section>
  );
}
