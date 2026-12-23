import { cn } from "@/lib/utils";

/** I giorni di una scheda, uno alla volta. Sul telefono scorrono di lato. */
export function BlockPicker({ blocks, value, onChange, today }: {
  blocks: { id: string; title: string }[];
  value: string;
  onChange: (id: string) => void;
  /** Il giorno previsto oggi dal calendario. */
  today?: string;
}) {
  return (
    <div role="group" aria-label="Giorni della scheda" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-1">
      {blocks.map((b) => (
        <button
          key={b.id}
          type="button"
          aria-pressed={b.id === value}
          onClick={() => onChange(b.id)}
          className={cn(
            "flex h-10 shrink-0 touch-manipulation select-none items-center gap-2 whitespace-nowrap rounded-md border px-3.5 text-sm font-medium transition-[color,background-color,border-color,transform] duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
            b.id === value ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-accent",
          )}
        >
          {b.title}
          {b.id === today && <span className="rounded bg-lane-yellow px-1.5 py-0.5 text-xs font-semibold text-foreground">Oggi</span>}
        </button>
      ))}
    </div>
  );
}
