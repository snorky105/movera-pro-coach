import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated?: () => void;
};

export function AddAthleteDialog({ open, onOpenChange, onCreated }: Props) {
  const { user } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [goal, setGoal] = useState("");
  const [program, setProgram] = useState("");
  const [status, setStatus] = useState("Attivo");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setFullName(""); setEmail(""); setGoal(""); setProgram(""); setStatus("Attivo"); setNotes("");
  };

  const handleSave = async () => {
    if (!user) {
      toast({ title: "Devi essere autenticato", variant: "destructive" });
      return;
    }
    if (!fullName.trim()) {
      toast({ title: "Inserisci il nome dell'atleta", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("athletes").insert({
      coach_id: user.id,
      full_name: fullName.trim(),
      email: email.trim() || null,
      goal: goal.trim() || null,
      program: program.trim() || null,
      status,
      notes: notes.trim() || null,
    });
    setSaving(false);
    if (error) {
      toast({ title: "Errore", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Atleta aggiunto", description: fullName });
    reset();
    onOpenChange(false);
    onCreated?.();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); onOpenChange(o); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Aggiungi atleta</DialogTitle>
          <DialogDescription>Inserisci i dati per aggiungerlo al tuo roster.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2">
          <div className="grid gap-2">
            <Label htmlFor="fullName">Nome completo *</Label>
            <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Es. Marco Bianchi" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="atleta@email.com" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="goal">Obiettivo</Label>
              <Input id="goal" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Definizione, Massa..." />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="program">Programma</Label>
              <Input id="program" value={program} onChange={(e) => setProgram(e.target.value)} placeholder="PPL, Upper/Lower..." />
            </div>
          </div>
          <div className="grid gap-2">
            <Label>Stato</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Attivo">Attivo</SelectItem>
                <SelectItem value="Nuovo">Nuovo</SelectItem>
                <SelectItem value="In pausa">In pausa</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="notes">Note</Label>
            <Textarea id="notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Annotazioni, infortuni, preferenze..." />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Annulla</Button>
          <Button onClick={handleSave} disabled={saving}>{saving ? "Salvataggio..." : "Aggiungi"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
