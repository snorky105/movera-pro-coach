import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/dates";
import {
  directoryKey,
  extendSponsorship,
  isSponsored,
  sortDirectory,
  SPONSOR_DAYS,
  type ProfessionalProfile,
} from "@/lib/directory";
import { fetchAll, unwrap } from "@/lib/query";
import { ROLE_LABELS } from "@/lib/roles";
import { LoadError } from "@/components/LoadError";

/** Profili professionali e sponsorizzazioni. Il trigger del database riserva la modifica all'admin. */
export function SponsorshipAdmin() {
  const queryClient = useQueryClient();
  const { data, isPending, error } = useQuery({
    queryKey: [...directoryKey, "admin"],
    queryFn: () =>
      fetchAll((from, to) => supabase.from("professional_profiles").select("*").order("id").range(from, to)),
  });
  const change = useMutation({
    mutationFn: async ({ profile, on }: { profile: ProfessionalProfile; on: boolean }) => {
      const values = { is_sponsored: on, sponsored_until: on ? extendSponsorship(profile) : null };
      const rows = unwrap(await supabase.from("professional_profiles").update(values).eq("id", profile.id).select("id"));
      if (!rows.length) throw new Error("Profilo non trovato o non modificabile.");
    },
    onSuccess: (_d, { on }) => toast({ title: on ? "Sponsorizzazione aggiornata" : "Sponsorizzazione disattivata" }),
    onError: (e) => toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" }),
    // Attende i dati nuovi: un secondo clic deve partire dalla scadenza aggiornata.
    onSettled: () => queryClient.invalidateQueries({ queryKey: directoryKey }),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Profili e sponsorizzazioni{data && ` (${data.length})`}</CardTitle>
        <p className="text-sm text-muted-foreground">
          I profili sponsorizzati appaiono per primi in vetrina, con l'etichetta, fino alla scadenza.
        </p>
      </CardHeader>
      <CardContent>
        {error ? (
          <LoadError error={error} />
        ) : isPending ? (
          <Skeleton className="h-40" />
        ) : data.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nessun professionista ha ancora creato il profilo.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Professionista</TableHead>
                <TableHead>Ruolo</TableHead>
                <TableHead>Vetrina</TableHead>
                <TableHead>Sponsorizzazione</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortDirectory(data).map((p) => {
                const active = isSponsored(p);
                return (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.display_name}</TableCell>
                    <TableCell>{ROLE_LABELS[p.role_type]}</TableCell>
                    <TableCell>{p.is_listed ? "Visibile" : "Nascosto"}</TableCell>
                    <TableCell>
                      {active ? (
                        <Badge className="whitespace-nowrap">Fino al {formatDate(p.sponsored_until!)}</Badge>
                      ) : p.is_sponsored ? (
                        `Scaduta il ${formatDate(p.sponsored_until!)}`
                      ) : (
                        "No"
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        {active && (
                          <ConfirmButton
                            size="sm"
                            variant="ghost"
                            disabled={change.isPending}
                            aria-label={`Disattiva sponsorizzazione di ${p.display_name}`}
                            title="Disattivare la sponsorizzazione?"
                            description={`${p.display_name} perderà subito la posizione in evidenza e i giorni rimanenti.`}
                            confirmLabel="Disattiva"
                            onConfirm={() => change.mutate({ profile: p, on: false })}
                          >
                            Disattiva
                          </ConfirmButton>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={change.isPending}
                          aria-label={`${active ? "Prolunga" : "Sponsorizza"} ${p.display_name} di ${SPONSOR_DAYS} giorni`}
                          onClick={() => change.mutate({ profile: p, on: true })}
                        >
                          {active ? "Prolunga" : "Sponsorizza"} (+{SPONSOR_DAYS} giorni)
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
