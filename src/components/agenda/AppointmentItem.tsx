import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { CALENDAR_KEY, cancelAppointment, type Appointment } from "@/lib/agenda";
import { formatDate } from "@/lib/dates";

const isLink = (place: string) => /^https?:\/\/\S+$/i.test(place.trim());

/** Appuntamento nel dettaglio del giorno. `onEdit` solo per il professionista. */
export function AppointmentItem({ appointment: a, person, onEdit }: {
  appointment: Appointment;
  person: string;
  onEdit?: () => void;
}) {
  const queryClient = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => cancelAppointment(a.id),
    onSuccess: () => toast({ title: "Appuntamento annullato", description: "L'altra persona riceve una notifica nell'app." }),
    onError: (e) => toast({ title: "Appuntamento non annullato", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: CALENDAR_KEY }),
  });
  const end = new Date(Date.parse(a.starts_at) + a.duration_min * 60_000);
  const open = !a.cancelled_at && end.getTime() > Date.now();

  return (
    <div className="space-y-3">
      <div className="text-sm">
        <p className={a.cancelled_at ? "font-medium line-through break-words" : "font-medium break-words"}>{a.title}</p>
        <p className="text-muted-foreground">
          {formatDate(a.starts_at, "HH:mm")} - {formatDate(end.toISOString(), "HH:mm")}, con {person}
        </p>
        {a.cancelled_at && <p className="text-destructive">Annullato</p>}
        {a.place && (
          isLink(a.place) ? (
            <a href={a.place.trim()} target="_blank" rel="noopener noreferrer" className="text-primary underline break-all">{a.place}</a>
          ) : (
            <p className="break-words">{a.place}</p>
          )
        )}
        {a.notes && <p className="text-muted-foreground mt-1 whitespace-pre-line break-words">{a.notes}</p>}
      </div>
      {open && (
        <div className="flex flex-wrap gap-2">
          {onEdit && <Button size="sm" variant="outline" onClick={onEdit}>Modifica</Button>}
          <ConfirmButton
            size="sm"
            variant="ghost"
            disabled={cancel.isPending}
            title="Annullare l'appuntamento?"
            description={`"${a.title}" con ${person} verrà annullato. Non si può ripristinare.`}
            confirmLabel="Annulla appuntamento"
            onConfirm={() => cancel.mutate()}
          >
            Annulla appuntamento
          </ConfirmButton>
        </div>
      )}
    </div>
  );
}
