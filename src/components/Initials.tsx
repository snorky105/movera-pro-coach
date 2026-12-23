import { cn } from "@/lib/utils";

export const initialsOf = (name: string) =>
  name.split(" ").map((s) => s[0]).filter((c) => c && /\p{L}/u.test(c)).slice(0, 2).join("").toUpperCase();

/** Segnaposto con le iniziali: aiuta a ritrovare una persona in un elenco. Il nome è sempre scritto accanto. */
export function Initials({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary", className)}
    >
      {initialsOf(name)}
    </span>
  );
}
