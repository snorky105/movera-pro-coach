import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { callFunction } from "@/lib/functions";
import { unwrap } from "@/lib/query";
import { ROLE_LABELS, type AppRole } from "@/lib/roles";

type Summary = { email: string | null; athletes: number; professionals: number; subscription: boolean };

/** Eliminazione di un account altrui. Si conferma scrivendo l'email, che distingue anche gli omonimi. */
export function DeleteAccountButton({ userId, name, roles, onDeleted }: {
  userId: string;
  name: string;
  roles: AppRole[];
  onDeleted: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const summary = useQuery({
    queryKey: ["account-summary", userId],
    queryFn: async () =>
      unwrap(await supabase.rpc("admin_account_summary", { _user_id: userId })) as unknown as Summary,
    enabled: open,
    gcTime: 0,
    retry: false,
  });
  const remove = useMutation({
    mutationFn: () =>
      callFunction("delete-account", { user_id: userId }, "Eliminazione non completata. Riprova tra poco."),
    onSuccess: () => {
      toast({ title: "Account eliminato", description: name });
      setOpen(false);
      onDeleted();
    },
    onError: (e) => toast({ title: "Account non eliminato", description: e.message, variant: "destructive" }),
  });
  const data = summary.data;
  // Chi è registrato senza email si conferma con il codice mostrato nella finestra.
  const word = data && (data.email || userId.slice(0, 8));
  const confirmed = !!word && typed.trim().toLowerCase() === word.toLowerCase();
  const isPro = roles.includes("coach") || roles.includes("nutrizionista");

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (remove.isPending) return;
        setOpen(next);
        setTyped("");
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-1.5 text-destructive" aria-label={`Elimina l'account di ${name}`}>
          <Trash2 className="h-4 w-4" /> Elimina
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Eliminare l'account di {name}?</AlertDialogTitle>
          <AlertDialogDescription>Operazione definitiva: i dati non si possono recuperare.</AlertDialogDescription>
        </AlertDialogHeader>
        {summary.error ? (
          <p className="text-sm text-destructive">{summary.error.message}</p>
        ) : !data ? (
          <Skeleton className="h-32" />
        ) : (
          <form
            id="delete-account"
            className="space-y-4 text-sm"
            onSubmit={(e) => {
              e.preventDefault();
              if (confirmed && !remove.isPending) remove.mutate();
            }}
          >
            <p className="break-words">
              <strong>{data.email || `Senza email, codice ${word}`}</strong>
              {roles.length > 0 && `, ${roles.map((r) => ROLE_LABELS[r]).join(", ")}`}
            </p>
            <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
              <li>Si eliminano profilo, collaborazioni, inviti, foto e video.</li>
              {roles.includes("atleta") && (
                <li>Si eliminano check-in, misure, schede, piani e diario, anche per i professionisti collegati ({data.professionals}).</li>
              )}
              {isPro && (
                <li>Gli atleti seguiti ({data.athletes}) restano senza questo professionista, ma conservano schede e piani ricevuti.</li>
              )}
              {data.subscription && <li>L'abbonamento si chiude subito, senza rimborso automatico.</li>}
            </ul>
            <div className="space-y-2">
              <Label htmlFor="delete-confirm">Per confermare scrivi {word}</Label>
              <Input id="delete-confirm" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
            </div>
          </form>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={remove.isPending}>Annulla</AlertDialogCancel>
          <Button type="submit" form="delete-account" variant="destructive" disabled={!confirmed || remove.isPending}>
            {remove.isPending ? "Eliminazione..." : "Elimina per sempre"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
