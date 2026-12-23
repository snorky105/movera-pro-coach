import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSports } from "@/hooks/useSports";
import { toast } from "@/hooks/use-toast";
import { useToday } from "@/hooks/useToday";
import { CALENDAR_KEY } from "@/lib/agenda";
import { formatDistance, parseDistance } from "@/lib/effort";
import { parseNumber, rangeError, toInput } from "@/lib/numbers";
import { saveSession, sessionsKey, type SportSession } from "@/lib/sportData";
import { DISCIPLINES } from "@/lib/sports";

const SELECT = "block h-10 w-full rounded-md border border-input bg-background px-3 text-base md:text-sm";
const EFFORT = ["Leggerissima", "Molto leggera", "Leggera", "Moderata", "Un po' dura", "Dura", "Molto dura", "Durissima", "Quasi massima", "Massima"];

export function SessionDialog({ athleteId, sport: initial, session, onClose }: {
  athleteId: string;
  sport: string;
  session?: SportSession;
  onClose: () => void;
}) {
  const { sports } = useSports();
  const queryClient = useQueryClient();
  const today = useToday();
  const [sport, setSport] = useState(session?.sport ?? initial);
  const [date, setDate] = useState(session?.session_date ?? today);
  const [match, setMatch] = useState(session?.is_match ?? false);
  const [minutes, setMinutes] = useState(toInput(session?.duration_min));
  const [rpe, setRpe] = useState(toInput(session?.rpe));
  const discipline = DISCIPLINES[sport];
  const [distance, setDistance] = useState(session?.distance_m ? formatDistance(session.distance_m, discipline === "swim") : "");
  const [notes, setNotes] = useState(session?.notes ?? "");

  const save = useMutation({
    mutationFn: (values: Omit<SportSession, "id">) => saveSession(athleteId, session?.id, values),
    onSuccess: () => {
      toast({ title: "Seduta salvata" });
      queryClient.invalidateQueries({ queryKey: sessionsKey(athleteId) });
      queryClient.invalidateQueries({ queryKey: CALENDAR_KEY });
      onClose();
    },
    onError: (e) => toast({ title: "Seduta non salvata", description: e.message, variant: "destructive" }),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const duration = parseNumber(minutes);
    const meters = discipline ? parseDistance(distance, discipline === "swim" ? "m" : "km") : null;
    const problem =
      !date || date > today
        ? "Scegli una data non futura."
        : duration === null
          ? "Inserisci la durata."
          : !rpe
            ? "Scegli quanto è stata dura."
            : rangeError([[duration, { label: "Durata", min: 1, max: 1440, integer: true }]]) ??
              (meters !== null && !(meters >= 1 && meters <= 1_000_000) ? "Distanza: scrivi per esempio 10 km o 800 m." : null);
    if (problem) {
      toast({ title: "Controlla i dati", description: problem, variant: "destructive" });
      return;
    }
    save.mutate({
      sport, session_date: date, is_match: match, duration_min: duration!, rpe: Number(rpe),
      distance_m: meters === null ? null : Math.round(meters), notes: notes.trim() || null,
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto" onInteractOutside={(e) => e.preventDefault()}>
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{session ? "Modifica seduta" : "Registra seduta"}</DialogTitle>
            <DialogDescription>Un allenamento, una partita o una gara.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-5">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium">Sport</span>
              <select className={SELECT} value={sport} onChange={(e) => setSport(e.target.value)}>
                {sports.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium">Tipo</span>
              <select className={SELECT} value={match ? "match" : "training"} onChange={(e) => setMatch(e.target.value === "match")}>
                <option value="training">Allenamento</option>
                <option value="match">Gara o partita</option>
              </select>
            </label>
            <Field label="Data" type="date" max={today} value={date} onChange={setDate} />
            <Field label="Durata (minuti)" inputMode="numeric" autoComplete="off" value={minutes} onChange={setMinutes} />
            <label className={`block space-y-1.5 ${discipline ? "" : "col-span-2"}`}>
              <span className="text-xs font-medium">Quanto è stata dura?</span>
              <select className={SELECT} value={rpe} onChange={(e) => setRpe(e.target.value)}>
                <option value="">Scegli</option>
                {EFFORT.map((name, i) => <option key={name} value={i + 1}>{i + 1}. {name}</option>)}
              </select>
            </label>
            {discipline && (
              <Field
                label="Distanza (facoltativa)"
                placeholder={discipline === "swim" ? "2000 m" : "10 km"}
                autoComplete="off"
                value={distance}
                onChange={setDistance}
              />
            )}
            <Field className="col-span-2" label="Note o risultato" maxLength={1000} value={notes} onChange={setNotes} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Annulla</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Salvataggio..." : "Salva seduta"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
