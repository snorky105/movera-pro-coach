import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AthleteSelect } from "@/components/agenda/AthleteSelect";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { LinkedAthlete } from "@/hooks/useLinkedAthletes";
import { toast } from "@/hooks/use-toast";
import { CALENDAR_KEY, saveAppointment, type Appointment, type AppointmentValues } from "@/lib/agenda";
import { formatDate, toDay } from "@/lib/dates";

/** Solo per i professionisti: crea o sposta un appuntamento con un atleta collegato. */
export function AppointmentDialog({ athletes, athleteId: initial, day, appointment, onClose }: {
  athletes: LinkedAthlete[];
  athleteId: string;
  day: string;
  appointment?: Appointment;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [athleteId, setAthleteId] = useState(appointment?.athlete_id ?? initial);
  const [form, setForm] = useState({
    title: appointment?.title ?? "",
    day: appointment ? toDay(new Date(appointment.starts_at)) : day,
    time: appointment ? formatDate(appointment.starts_at, "HH:mm") : "",
    duration: String(appointment?.duration_min ?? 60),
    place: appointment?.place ?? "",
    notes: appointment?.notes ?? "",
  });
  const set = (key: keyof typeof form) => (value: string) => setForm((p) => ({ ...p, [key]: value }));
  const save = useMutation({
    mutationFn: (values: AppointmentValues) => saveAppointment(athleteId, appointment?.id ?? null, values),
    onSuccess: () => {
      toast({ title: "Appuntamento salvato", description: "L'atleta riceve una notifica nell'app." });
      queryClient.invalidateQueries({ queryKey: CALENDAR_KEY });
      onClose();
    },
    onError: (e) => toast({ title: "Appuntamento non salvato", description: e.message, variant: "destructive" }),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const starts = new Date(`${form.day}T${form.time}:00`); // ora locale di chi scrive
    const duration = Number(form.duration);
    const problem = !athleteId ? "Scegli un atleta."
      : !form.title.trim() ? "Scrivi un titolo."
      : Number.isNaN(starts.getTime()) ? "Indica giorno e ora."
      : !appointment && starts.getTime() < Date.now() ? "L'orario scelto è già passato."
      : !Number.isInteger(duration) || duration < 5 || duration > 1440 ? "La durata va da 5 a 1440 minuti." : null;
    if (problem) {
      toast({ title: "Controlla i dati", description: problem, variant: "destructive" });
      return;
    }
    save.mutate({
      title: form.title.trim(),
      starts_at: starts.toISOString(),
      duration_min: duration,
      place: form.place.trim() || null,
      notes: form.notes.trim() || null,
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{appointment ? "Modifica appuntamento" : "Nuovo appuntamento"}</DialogTitle>
          <DialogDescription>Lo vedete solo tu e l'atleta, note comprese.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          {!appointment && <AthleteSelect athletes={athletes} value={athleteId} onChange={setAthleteId} />}
          <Field label="Titolo" value={form.title} onChange={set("title")} maxLength={120} placeholder="Es. Check mensile" />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <Field className="col-span-2 sm:col-span-1" label="Giorno" type="date" value={form.day} onChange={set("day")} />
            <Field label="Ora" type="time" value={form.time} onChange={set("time")} />
            <Field label="Durata (min)" type="number" min={5} step={5} value={form.duration} onChange={set("duration")} />
          </div>
          <Field label="Luogo o link (facoltativo)" value={form.place} onChange={set("place")} maxLength={300} />
          <div className="space-y-1.5">
            <Label htmlFor="appointment-notes" className="text-xs">Note (facoltative)</Label>
            <Textarea id="appointment-notes" rows={2} maxLength={1000} value={form.notes} onChange={(e) => set("notes")(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Annulla</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Salvataggio..." : "Salva appuntamento"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
