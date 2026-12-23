import { Badge } from "@/components/ui/badge";
import type { State } from "@/lib/payments";
import { cn } from "@/lib/utils";

const TONES: Record<State["tone"], string> = {
  ok: "border-primary/40 text-primary",
  soon: "border-foreground/30",
  bad: "border-destructive/50 text-destructive",
  none: "text-muted-foreground",
};

export const StateBadge = ({ state }: { state: State }) => (
  <Badge variant="outline" className={cn("shrink-0", TONES[state.tone])}>{state.label}</Badge>
);
