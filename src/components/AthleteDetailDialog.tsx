import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { Dumbbell, Moon, Footprints, TrendingUp, Save } from "lucide-react";

type Athlete = { id: string; full_name: string };

type DayLog = {
  log_date: string;
  trained: boolean;
  volume_kg: number | null;
  session_result: string | null;
  sleep_hours: number | null;
  steps: number | null;
};

const DAYS = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

function startOfWeek(d = new Date()) {
  const date = new Date(d);
  const day = (date.getDay() + 6) % 7; // Mon=0
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - day);
  return date;
}
function fmt(d: Date) {
  return d.toISOString().slice(0, 10);
}
function weekDates(base = new Date()) {
  const start = startOfWeek(base);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return fmt(d);
  });
}
function emptyLog(date: string): DayLog {
  return { log_date: date, trained: false, volume_kg: null, session_result: null, sleep_hours: null, steps: null };
}

interface Props {
  athlete: Athlete | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function AthleteDetailDialog({ athlete, open, onOpenChange }: Props) {
  const { user } = useAuth();
  const [weekStart, setWeekStart] = useState(() => startOfWeek());
  const [logs, setLogs] = useState<Record<string, DayLog>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const dates = useMemo(() => weekDates(weekStart), [weekStart]);

  useEffect(() => {
    if (!open || !athlete) return;
    setWeekStart(startOfWeek());
  }, [open, athlete?.id]);

  useEffect(() => {
    if (!open || !athlete) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data, error } = await (supabase as any)
        .from("athlete_daily_logs")
        .select("log_date, trained, volume_kg, session_result, sleep_hours, steps")
        .eq("athlete_id", athlete.id)
        .in("log_date", dates);
      setLoading(false);
      if (cancelled) return;
      if (error) {
        toast({ title: "Errore caricamento log", description: error.message, variant: "destructive" });
        return;
      }
      const map: Record<string, DayLog> = {};
      dates.forEach((d) => (map[d] = emptyLog(d)));
      (data ?? []).forEach((row: any) => {
        map[row.log_date] = { ...emptyLog(row.log_date), ...row };
      });
      setLogs(map);
    })();
    return () => { cancelled = true; };
  }, [open, athlete?.id, weekStart]);

  const update = (date: string, patch: Partial<DayLog>) => {
    setLogs((prev) => ({ ...prev, [date]: { ...prev[date], ...patch } }));
  };

  const numOrNull = (v: string) => (v.trim() === "" ? null : Number(v));

  const stats = useMemo(() => {
    const arr = dates.map((d) => logs[d] ?? emptyLog(d));
    const trainedDays = arr.filter((l) => l.trained).length;
    const totalVolume = arr.reduce((s, l) => s + (l.trained ? Number(l.volume_kg ?? 0) : 0), 0);
    const sleepVals = arr.map((l) => Number(l.sleep_hours ?? 0)).filter((n) => n > 0);
    const stepsVals = arr.map((l) => Number(l.steps ?? 0)).filter((n) => n > 0);
    const avgSleep = sleepVals.length ? sleepVals.reduce((a, b) => a + b, 0) / sleepVals.length : 0;
    const avgSteps = stepsVals.length ? stepsVals.reduce((a, b) => a + b, 0) / stepsVals.length : 0;
    return { trainedDays, totalVolume, avgSleep, avgSteps };
  }, [logs, dates]);

  const save = async () => {
    if (!user || !athlete) return;
    setSaving(true);
    const rows = dates.map((d) => ({
      athlete_id: athlete.id,
      coach_id: user.id,
      log_date: d,
      trained: logs[d]?.trained ?? false,
      volume_kg: logs[d]?.volume_kg ?? null,
      session_result: logs[d]?.session_result ?? null,
      sleep_hours: logs[d]?.sleep_hours ?? null,
      steps: logs[d]?.steps ?? null,
    }));
    const { error } = await (supabase as any)
      .from("athlete_daily_logs")
      .upsert(rows, { onConflict: "athlete_id,log_date" });
    setSaving(false);
    if (error) {
      toast({ title: "Errore salvataggio", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Log settimana salvato" });
  };

  const shiftWeek = (delta: number) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + delta * 7);
    setWeekStart(startOfWeek(d));
  };

  const weekLabel = `${dates[0]} → ${dates[6]}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{athlete?.full_name ?? "Atleta"}</DialogTitle>
          <DialogDescription>Registro settimanale allenamenti, sonno e passi.</DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => shiftWeek(-1)}>← Settimana</Button>
            <span className="text-sm text-muted-foreground">{weekLabel}</span>
            <Button variant="outline" size="sm" onClick={() => shiftWeek(1)}>Settimana →</Button>
          </div>
          <Button variant="outline" size="sm" onClick={() => setWeekStart(startOfWeek())}>Oggi</Button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
          <StatMini icon={Dumbbell} label="Giorni allenati" value={`${stats.trainedDays}/7`} />
          <StatMini icon={TrendingUp} label="Volume settimanale" value={`${stats.totalVolume.toLocaleString()} kg`} />
          <StatMini icon={Moon} label="Media sonno" value={`${stats.avgSleep.toFixed(1)} h`} />
          <StatMini icon={Footprints} label="Media passi" value={`${Math.round(stats.avgSteps).toLocaleString()}`} />
        </div>

        <div className="space-y-3">
          {dates.map((d, i) => {
            const log = logs[d] ?? emptyLog(d);
            return (
              <Card key={d} className="p-4 border-border/60">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-sm font-semibold">{DAYS[i]} <span className="text-muted-foreground font-normal">· {d}</span></p>
                  </div>
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <Checkbox
                      checked={log.trained}
                      onCheckedChange={(v) => update(d, { trained: Boolean(v) })}
                    />
                    Allenato
                  </label>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Volume (kg)</Label>
                    <Input
                      type="number"
                      inputMode="decimal"
                      disabled={!log.trained}
                      value={log.volume_kg ?? ""}
                      onChange={(e) => update(d, { volume_kg: numOrNull(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Sonno (h)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={log.sleep_hours ?? ""}
                      onChange={(e) => update(d, { sleep_hours: numOrNull(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Passi</Label>
                    <Input
                      type="number"
                      value={log.steps ?? ""}
                      onChange={(e) => update(d, { steps: numOrNull(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1 md:col-span-1">
                    <Label className="text-xs">Risultato sessione</Label>
                    <Textarea
                      rows={1}
                      disabled={!log.trained}
                      placeholder="Come è andata..."
                      value={log.session_result ?? ""}
                      onChange={(e) => update(d, { session_result: e.target.value })}
                    />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        <div className="flex justify-end gap-2 mt-6">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Chiudi</Button>
          <Button onClick={save} disabled={saving || loading} className="gap-2">
            <Save className="h-4 w-4" /> {saving ? "Salvo..." : "Salva settimana"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function StatMini({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <Card className="p-3 border-border/60">
      <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1">
        <Icon className="h-3.5 w-3.5" /> {label}
      </div>
      <p className="text-lg font-semibold">{value}</p>
    </Card>
  );
}
