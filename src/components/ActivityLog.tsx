import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { ACTIVITY_PAGE, CATEGORIES, describeActivity, fetchActivity } from "@/lib/activity";
import { formatDate } from "@/lib/dates";

/** Registro attività: il proprio, oppure (`all`, solo admin) quello di tutta la piattaforma. */
export function ActivityLog({ all = false }: { all?: boolean }) {
  const { user } = useAuth();
  const [category, setCategory] = useState<string | null>(null);
  const { data, error, isPending, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteQuery({
    queryKey: ["activity", user?.id, all, category],
    queryFn: ({ pageParam }) => fetchActivity(all, category, pageParam),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => (last.length < ACTIVITY_PAGE ? undefined : last[last.length - 1].id),
    enabled: !!user,
  });
  const rows = data?.pages.flat() ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Categoria">
        {[["Tutte", null] as const, ...Object.entries(CATEGORIES)].map(([label, value]) => (
          <Button
            key={label}
            size="sm"
            variant={category === value ? "default" : "outline"}
            aria-pressed={category === value}
            onClick={() => setCategory(value)}
          >
            {label}
          </Button>
        ))}
      </div>
      {error ? (
        <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>
      ) : isPending ? (
        <Skeleton className="h-60" />
      ) : rows.length === 0 ? (
        <Card className="p-10 text-center border-border/60 text-muted-foreground">Nessuna attività registrata.</Card>
      ) : (
        <Card className="border-border/60">
          <ul aria-label="Attività" className="divide-y divide-border/60">
            {rows.map((row) => {
              const a = describeActivity(row);
              return (
                <li key={row.id} className="px-5 py-3.5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                  <div className="min-w-0">
                    <p className="text-sm font-medium break-words">
                      {a.label}
                      {a.detail && <span className="font-normal text-muted-foreground">: {a.detail}</span>}
                    </p>
                    <p className="text-xs text-muted-foreground break-words">
                      Da: {a.actor}
                      {a.subject && `, per: ${a.subject}`}
                    </p>
                  </div>
                  <time dateTime={row.created_at} className="text-xs text-muted-foreground whitespace-nowrap">
                    {formatDate(row.created_at, "d MMM yyyy, HH:mm")}
                  </time>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      {hasNextPage && (
        <div className="text-center">
          <Button variant="outline" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>
            {isFetchingNextPage ? "Caricamento..." : "Mostra altre"}
          </Button>
        </div>
      )}
    </div>
  );
}
