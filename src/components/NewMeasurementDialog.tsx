import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export type MeasurementEntry = {
  date: string;
  weight: number;
  petto?: number;
  vita?: number;
  fianchi?: number;
  braccio?: number;
  coscia?: number;
  polpaccio?: number;
};

interface Props {
  trigger: React.ReactNode;
  onCreated: (m: MeasurementEntry) => void;
}

const fields: { key: keyof MeasurementEntry; label: string }[] = [
  { key: "petto", label: "Petto (cm)" },
  { key: "vita", label: "Vita (cm)" },
  { key: "fianchi", label: "Fianchi (cm)" },
  { key: "braccio", label: "Braccio (cm)" },
  { key: "coscia", label: "Coscia (cm)" },
  { key: "polpaccio", label: "Polpaccio (cm)" },
];

export function NewMeasurementDialog({ trigger, onCreated }: Props) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [weight, setWeight] = useState("");
  const [vals, setVals] = useState<Record<string, string>>({});

  const submit = () => {
    const w = parseFloat(weight);
    if (!w || isNaN(w)) {
      toast.error("Inserisci un peso valido");
      return;
    }
    const entry: MeasurementEntry = { date, weight: w };
    fields.forEach((f) => {
      const v = parseFloat(vals[f.key as string] || "");
      if (!isNaN(v)) (entry as any)[f.key] = v;
    });
    onCreated(entry);
    toast.success("Misurazione registrata");
    setOpen(false);
    setWeight("");
    setVals({});
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Nuova misurazione</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="date">Data</Label>
              <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="weight">Peso (kg)</Label>
              <Input id="weight" type="number" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {fields.map((f) => (
              <div key={f.key as string}>
                <Label>{f.label}</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={vals[f.key as string] || ""}
                  onChange={(e) => setVals((p) => ({ ...p, [f.key as string]: e.target.value }))}
                />
              </div>
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Annulla</Button>
          <Button onClick={submit}>Salva</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
