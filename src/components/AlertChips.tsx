import type { Alert, AlertKind } from "@/lib/alerts";
import { cn } from "@/lib/utils";

/** Il colore raggruppa, il testo spiega: rosa per come sta l'atleta, giallo per i piani, neutro per chi non scrive. */
const FILL: Record<AlertKind, string> = {
  body: "bg-lane-pink",
  plan: "bg-lane-yellow",
  silent: "bg-secondary",
};

export function AlertChips({ alerts }: { alerts: Alert[] }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {alerts.map((a) => (
        <span key={a.message} className={cn("rounded px-2 py-0.5 text-xs font-medium text-foreground", FILL[a.kind])}>
          {a.message}
        </span>
      ))}
    </span>
  );
}
