import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import { LucideIcon } from "lucide-react";

interface StatCardProps {
  label: string;
  value: string;
  delta?: { value: string; positive?: boolean };
  icon: LucideIcon;
  accent?: "primary" | "accent" | "success";
}

export function StatCard({ label, value, delta, icon: Icon, accent = "primary" }: StatCardProps) {
  const accentClasses = {
    primary: "bg-primary-soft text-primary",
    accent: "bg-accent-soft text-accent",
    success: "bg-primary-soft text-success",
  };

  return (
    <Card className="p-5 shadow-soft hover:shadow-card transition-base border-border/60 animate-fade-in-up">
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <p className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
            {label}
          </p>
          <p className="font-display text-3xl font-semibold tracking-tight text-foreground">
            {value}
          </p>
        </div>
        <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center", accentClasses[accent])}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      {delta && (
        <div className="mt-3 flex items-center gap-1 text-xs">
          {delta.positive ? (
            <ArrowUpRight className="h-3.5 w-3.5 text-success" />
          ) : (
            <ArrowDownRight className="h-3.5 w-3.5 text-destructive" />
          )}
          <span className={cn("font-medium", delta.positive ? "text-success" : "text-destructive")}>
            {delta.value}
          </span>
          <span className="text-muted-foreground">vs settimana scorsa</span>
        </div>
      )}
    </Card>
  );
}
