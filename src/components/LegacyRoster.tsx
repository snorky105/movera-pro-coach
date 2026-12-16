import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { AthleteDetailDialog } from "@/components/AthleteDetailDialog";
import { CoachExportDialog } from "@/components/CoachExportDialog";
import { ConfirmButton } from "@/components/ConfirmButton";
import { InviteAthleteDialog } from "@/components/InviteAthleteDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LEGACY_ROSTER_KEY, type LegacyAthlete } from "@/hooks/useLegacyRoster";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { AssignmentType } from "@/lib/assignments";
import { unwrap } from "@/lib/query";

/** Vecchio elenco tenuto a mano: da qui si invitano, si esportano e si eliminano gli atleti. */
export function LegacyRoster({ athletes, type }: { athletes: LegacyAthlete[]; type: AssignmentType }) {
  const queryClient = useQueryClient();
  const [exportOpen, setExportOpen] = useState(false);
  const [history, setHistory] = useState<LegacyAthlete | null>(null);
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const rows = unwrap(await supabase.from("athletes").delete().eq("id", id).select("id"));
      if (!rows.length) throw new Error("Atleta non trovato o non eliminabile.");
    },
    onSuccess: () => toast({ title: "Atleta eliminato dal vecchio elenco" }),
    onError: (e) => toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [LEGACY_ROSTER_KEY] }),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground max-w-2xl">
          Atleti annotati a mano, senza account. Invitali per lavorare con loro su schede e progressi; quando non ti
          servono più, eliminali da qui.
        </p>
        <Button variant="outline" className="gap-2" onClick={() => setExportOpen(true)}>
          <Download className="h-4 w-4" /> Esporta vecchio elenco
        </Button>
      </div>
      <Card className="border-border/60 p-2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Atleta</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Obiettivo</TableHead>
              <TableHead>Programma</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {athletes.map((a) => (
              <TableRow key={a.id}>
                <TableCell>
                  <p className="font-medium">{a.full_name}</p>
                  {a.notes && <p className="text-xs text-muted-foreground line-clamp-2">{a.notes}</p>}
                </TableCell>
                <TableCell>{a.email ?? "-"}</TableCell>
                <TableCell>{a.goal ?? "-"}</TableCell>
                <TableCell>{a.program ?? "-"}</TableCell>
                <TableCell>
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="outline" aria-label={`Storico di ${a.full_name}`} onClick={() => setHistory(a)}>
                      Storico
                    </Button>
                    <InviteAthleteDialog
                      type={type}
                      defaultEmail={a.email ?? ""}
                      trigger={<Button size="sm" variant="outline" aria-label={`Invita ${a.full_name}`}>Invita</Button>}
                      onInvited={() => queryClient.invalidateQueries({ queryKey: ["team"] })}
                    />
                    <ConfirmButton
                      size="sm"
                      variant="ghost"
                      disabled={remove.isPending}
                      aria-label={`Elimina ${a.full_name}`}
                      title={`Eliminare ${a.full_name} dal vecchio elenco?`}
                      description="Verranno eliminati anche le note e il registro giornaliero. Un eventuale collegamento con l'atleta non cambia."
                      confirmLabel="Elimina"
                      onConfirm={() => remove.mutate(a.id)}
                    >
                      Elimina
                    </ConfirmButton>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <CoachExportDialog source="legacy" open={exportOpen} onOpenChange={setExportOpen} />
      <AthleteDetailDialog athlete={history} open={!!history} onOpenChange={(v) => !v && setHistory(null)} />
    </div>
  );
}
