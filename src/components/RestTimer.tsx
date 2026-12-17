import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/effort";
import { alarm, type Rest } from "@/lib/rest";

/** Conto alla rovescia del recupero. Si basa sull'ora di fine: resta giusto anche se la pagina si addormenta. */
export function RestTimer({ rest, onChange }: { rest: Rest; onChange: (rest: Rest | null) => void }) {
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((rest.endsAt - now) / 1000));
  const over = left === 0;

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [rest.endsAt]);

  useEffect(() => {
    if (over) alarm();
  }, [over]);

  // Con lo schermo spento il telefono non suona: dove si può, lo si tiene acceso.
  useEffect(() => {
    if (over) return;
    let lock: WakeLockSentinel | undefined;
    let ended = false;
    navigator.wakeLock?.request("screen").then(
      (l) => {
        if (ended) void l.release();
        else lock = l;
      },
      () => {},
    );
    return () => {
      ended = true;
      void lock?.release();
    };
  }, [over]);

  return (
    <>
      {/* Spazio in fondo: la barra non deve coprire gli ultimi pulsanti. */}
      <div aria-hidden className="h-20" />
      <section
        aria-label="Timer di recupero"
        className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-md items-center gap-3 rounded-lg bg-primary px-4 py-3 text-primary-foreground"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">{rest.exercise}</p>
          <p role="timer" className="font-display text-2xl font-bold tabular-nums">
            {over ? "Riparti!" : formatDuration(left)}
          </p>
        </div>
        <span role="status" className="sr-only">{over ? "Recupero finito" : ""}</span>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => onChange({ ...rest, endsAt: Math.max(rest.endsAt, Date.now()) + 15_000 })}
        >
          +15 sec
        </Button>
        <Button size="sm" variant="secondary" onClick={() => onChange(null)}>Chiudi</Button>
      </section>
    </>
  );
}
