import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/dates";
import { unwrap } from "@/lib/query";
import type { ErrorSource } from "@/lib/reportError";
import { LoadError } from "@/components/LoadError";

const LIMIT = 100;
const KEY = ["app-errors"];
const SOURCES: Record<ErrorSource, string> = {
  render: "Pagina bloccata",
  script: "Script",
  query: "Caricamento dati",
  mutation: "Salvataggio",
  email: "Invio email",
};

/** Errori dell'app raggruppati, dal più recente. Solo per l'admin. */
export function AppErrors() {
  const queryClient = useQueryClient();
  const { data, isPending, error, refetch, isFetching } = useQuery({
    queryKey: KEY,
    queryFn: async () =>
      unwrap(
        await supabase
          .from("app_errors")
          .select("fingerprint, source, message, stack, path, user_agent, occurrences, first_seen, last_seen, user:profiles(full_name)")
          .order("last_seen", { ascending: false })
          .limit(LIMIT),
      ),
  });
  const resolve = useMutation({
    mutationFn: async (fingerprint: string) =>
      unwrap(await supabase.from("app_errors").delete().eq("fingerprint", fingerprint).select("fingerprint")),
    onSuccess: () => toast({ title: "Errore segnato come risolto" }),
    onError: (e) => toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="text-lg">Errori dell'app</CardTitle>
          <p className="text-sm text-muted-foreground mt-1">
            {data?.length === LIMIT ? `Gli ultimi ${LIMIT}. ` : ""}
            Se un errore risolto si ripresenta, ricompare qui. Dopo 90 giorni senza ripetersi viene eliminato.
          </p>
        </div>
        <Button size="sm" variant="outline" disabled={isFetching} onClick={() => refetch()}>Aggiorna errori</Button>
      </CardHeader>
      <CardContent>
        {error ? (
          <LoadError error={error} />
        ) : isPending ? (
          <Skeleton className="h-40" />
        ) : data.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nessun errore registrato.</p>
        ) : (
          <ul aria-label="Errori" className="divide-y divide-border/60">
            {data.map((e) => (
              <li key={e.fingerprint} className="py-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-64 space-y-1.5">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant={e.source === "render" ? "destructive" : "outline"}>
                      {SOURCES[e.source as ErrorSource] ?? e.source}
                    </Badge>
                    <Badge variant="secondary">{e.occurrences === 1 ? "1 volta" : `${e.occurrences} volte`}</Badge>
                  </div>
                  <p className="text-sm font-medium break-words">{e.message}</p>
                  <p className="text-xs text-muted-foreground break-words">
                    {e.path}, ultima volta {formatDate(e.last_seen, "d MMM yyyy, HH:mm")}, utente:{" "}
                    {e.user?.full_name ?? "non disponibile"}
                  </p>
                  <details className="text-xs text-muted-foreground">
                    <summary className="cursor-pointer">Dettagli tecnici</summary>
                    <p className="mt-2 break-words">Prima volta: {formatDate(e.first_seen, "d MMM yyyy, HH:mm")}</p>
                    {e.user_agent && <p className="mt-1 break-words">Browser: {e.user_agent}</p>}
                    {e.stack && <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all">{e.stack}</pre>}
                  </details>
                </div>
                <ConfirmButton
                  size="sm"
                  variant="outline"
                  disabled={resolve.isPending}
                  aria-label={`Risolto: ${e.message}`}
                  title="Segnare l'errore come risolto?"
                  description="La voce e i dettagli tecnici verranno eliminati."
                  confirmLabel="Risolto"
                  onConfirm={() => resolve.mutate(e.fingerprint)}
                >
                  Risolto
                </ConfirmButton>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
