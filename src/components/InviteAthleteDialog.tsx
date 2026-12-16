import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { ASSIGNMENT_LABELS, type AssignmentType } from "@/lib/assignments";
import { flushEmails } from "@/lib/notify";
import { unwrap } from "@/lib/query";

type Props = {
  type: AssignmentType;
  onInvited: () => void;
  defaultEmail?: string;
  trigger?: React.ReactNode;
};

export function InviteAthleteDialog({ type, onInvited, defaultEmail = "", trigger }: Props) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(defaultEmail);

  const invite = useMutation({
    mutationFn: async (_email: string) => {
      unwrap(await supabase.rpc("invite_athlete", { _email, _type: type }));
      flushEmails();
    },
    onSuccess: (_data, invited) => {
      toast({
        title: "Invito registrato",
        description: `Avvisiamo ${invited} via email. Troverà l'invito in "Il mio Team & Inviti".`,
      });
      setOpen(false);
      setEmail(defaultEmail);
      onInvited();
    },
    onError: (e) => toast({ title: "Invito non riuscito", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="gap-2">
            <UserPlus className="h-4 w-4" /> Invita Atleta
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            invite.mutate(email.trim());
          }}
        >
          <DialogHeader>
            <DialogTitle>Invita Atleta</DialogTitle>
            <DialogDescription>
              Collegamento di tipo {ASSIGNMENT_LABELS[type]}. Vedrai i dati solo dopo che l'atleta avrà
              accettato. Se non è ancora registrato, troverà l'invito iscrivendosi con questa email entro
              30 giorni.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 py-5">
            <Label htmlFor="invite-email">Email dell'atleta</Label>
            <Input
              id="invite-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="atleta@email.com"
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={invite.isPending}>
              {invite.isPending ? "Invio..." : "Invita"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
