import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import { Page } from "@/components/Page";
import { LoadError } from "@/components/LoadError";

type Props<T> = {
  title: string;
  description: string;
  newLabel: string;
  empty: string;
  query: { data?: T[]; isPending: boolean; error: Error | null };
  nameOf: (item: T) => string;
  subtitle?: (item: T) => string | null;
  badge?: (item: T) => React.ReactNode;
  summary: (item: T) => string;
  /** Contenuto da aprire a richiesta. */
  content?: (item: T) => React.ReactNode;
  remove: { fn: (id: string) => Promise<unknown>; queryKey: unknown[]; title: string; done: string; warning: string };
  /** Senza `item` se ne crea uno nuovo. */
  editor: (item: T | undefined, close: () => void) => React.ReactNode;
  assign?: (item: T, close: () => void) => React.ReactNode;
  assignLabel?: string;
  /** Prima dell'elenco, sempre visibile. */
  top?: React.ReactNode;
};

/** Pagina del materiale riutilizzabile di un professionista: modelli, ricette, alimenti. */
export function LibraryPage<T extends { id: string }>({
  title, description, newLabel, empty, query, nameOf, subtitle, badge, summary, content, remove, editor, assign, assignLabel = "Assegna", top,
}: Props<T>) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<{ item?: T } | null>(null);
  const [assigning, setAssigning] = useState<T | null>(null);
  const deletion = useMutation({
    mutationFn: remove.fn,
    onSuccess: () => toast({ title: remove.done }),
    onError: (e) => toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: remove.queryKey }),
  });

  return (
    <Page width="narrow">
      <PageHeader title={title} description={description}>
        <Button className="gap-1.5" onClick={() => setEditing({})}>
          <Plus className="h-4 w-4" /> {newLabel}
        </Button>
      </PageHeader>
      {top}
      {query.error ? (
        <LoadError error={query.error} />
      ) : query.isPending || !query.data ? (
        <Skeleton className="h-60" />
      ) : query.data.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{empty}</p>
      ) : (
        <div className="space-y-4">
          {query.data.map((item) => {
            const text = subtitle?.(item);
            return (
              <Card key={item.id} role="article" aria-label={nameOf(item)} className="p-4 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-xl font-bold flex flex-wrap items-center gap-2.5">
                      {nameOf(item)}
                      {badge?.(item)}
                    </h2>
                    {text && <p className="text-sm text-muted-foreground mt-1 whitespace-pre-line">{text}</p>}
                    <p className="text-xs text-muted-foreground mt-1">{summary(item)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {assign && <Button size="sm" onClick={() => setAssigning(item)}>{assignLabel}</Button>}
                    <Button size="sm" variant="outline" onClick={() => setEditing({ item })}>Modifica</Button>
                    <ConfirmButton
                      size="sm"
                      variant="ghost"
                      disabled={deletion.isPending}
                      title={remove.title}
                      description={`"${nameOf(item)}" verrà eliminato. ${remove.warning}`}
                      confirmLabel="Elimina"
                      onConfirm={() => deletion.mutate(item.id)}
                    >
                      Elimina
                    </ConfirmButton>
                  </div>
                </div>
                {content && (
                  <details className="mt-4">
                    <summary className="text-sm cursor-pointer text-muted-foreground hover:text-foreground">Mostra contenuto</summary>
                    <div className="mt-4">{content(item)}</div>
                  </details>
                )}
              </Card>
            );
          })}
        </div>
      )}
      {editing && editor(editing.item, () => setEditing(null))}
      {assign && assigning && assign(assigning, () => setAssigning(null))}
    </Page>
  );
}
