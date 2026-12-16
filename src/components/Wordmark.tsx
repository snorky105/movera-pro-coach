import { cn } from "@/lib/utils";

/** Il nome del prodotto, sempre uguale. `short` nella barra laterale chiusa. */
export const Wordmark = ({ short = false, className }: { short?: boolean; className?: string }) => (
  <span aria-label="Movera" className={cn("font-display font-bold tracking-tight leading-none", className)}>
    {short ? "M" : "Movera"}
  </span>
);
