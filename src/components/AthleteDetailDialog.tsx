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
import { Dumbbell, Moon, Footprints, TrendingUp, Save, Scale, Eye, type LucideIcon } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  Brush,
  ReferenceLine,
} from "recharts";


type Athlete = { id: string; full_name: string };

type DayLog = {
  log_date: string;
  trained: boolean;
  volume_kg: number | null;
  session_result: string | null;
  sleep_hours: number | null;
  steps: number | null;
  weight_kg: number | null;
};

const DAYS = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

function startOfWeek(d = new Date()) {
  const date = new Date(d);
  const day = (date.getDay() + 6) % 7;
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
function rangeDates(weekStart: Date, weeks: number) {
  const start = new Date(weekStart);
  start.setDate(start.getDate() - (weeks - 1) * 7);
  return Array.from({ length: weeks * 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return fmt(d);
  });
}
function shortLabel(iso: string) {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

function emptyLog(date: string): DayLog {
  return {
    log_date: date,
    trained: false,
    volume_kg: null,
    session_result: null,
    sleep_hours: null,
    steps: null,
    weight_kg: null,
  };
}

interface Props {
  athlete: Athlete | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function AthleteDetailDialog({ athlete, open, onOpenChange }: Props) {
  const { user, role } = useAuth();
  const readOnly = role === "coach";
  const [weekStart, setWeekStart] = useState(() => startOfWeek());
  const [rangeWeeks, setRangeWeeks] = useState(1);
  const [logs, setLogs] = useState<Record<string, DayLog>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeDate, setActiveDate] = useState<string | null>(null);

  const dates = useMemo(() => weekDates(weekStart), [weekStart]);
  const chartDates = useMemo(() => rangeDates(weekStart, rangeWeeks), [weekStart, rangeWeeks]);

  useEffect(() => {
    if (!open || !athlete) return;
    setWeekStart(startOfWeek());
    setActiveDate(null);
  }, [open, athlete?.id]);

  useEffect(() => {
    if (!open || !athlete) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("athlete_daily_logs")
        .select("log_date, trained, volume_kg, session_result, sleep_hours, steps, weight_kg")
        .eq("athlete_id", athlete.id)
        .in("log_date", chartDates);
      setLoading(false);
      if (cancelled) return;
      if (error) {
        toast({ title: "Errore caricamento log", description: error.message, variant: "destructive" });
        return;
      }
      const map: Record<string, DayLog> = {};
      chartDates.forEach((d) => (map[d] = emptyLog(d)));
      (data ?? []).forEach((row) => {
        map[row.log_date] = { ...emptyLog(row.log_date), ...row };
      });
      setLogs(map);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, athlete?.id, weekStart, rangeWeeks]);

  const update = (date: string, patch: Partial<DayLog>) => {
    if (readOnly) return;
    setLogs((prev) => ({ ...prev, [date]: { ...prev[date], ...patch } }));
  };

  const numOrNull = (v: string) => (v.trim() === "" ? null : Number(v));

  const stats = useMemo(() => {
    const arr = dates.map((d) => logs[d] ?? emptyLog(d));
    const trainedDays = arr.filter((l) => l.trained).length;
    const totalVolume = arr.reduce((s, l) => s + (l.trained ? Number(l.volume_kg ?? 0) : 0), 0);
    const sleepVals = arr.map((l) => Number(l.sleep_hours ?? 0)).filter((n) => n > 0);
    const stepsVals = arr.map((l) => Number(l.steps ?? 0)).filter((n) => n > 0);
    const weightVals = arr.map((l) => Number(l.weight_kg ?? 0)).filter((n) => n > 0);
    const avgSleep = sleepVals.length ? sleepVals.reduce((a, b) => a + b, 0) / sleepVals.length : 0;
    const avgSteps = stepsVals.length ? stepsVals.reduce((a, b) => a + b, 0) / stepsVals.length : 0;
    const avgWeight = weightVals.length ? weightVals.reduce((a, b) => a + b, 0) / weightVals.length : 0;
    return { trainedDays, totalVolume, avgSleep, avgSteps, avgWeight };
  }, [logs, dates]);

  const chartData = useMemo(
    () =>
      chartDates.map((d, i) => {
        const l = logs[d] ?? emptyLog(d);
        return {
          date: d,
          day: rangeWeeks === 1 ? DAYS[i % 7] : shortLabel(d),
          fullLabel: `${DAYS[i % 7]} ${shortLabel(d)}`,
          volume: l.trained ? Number(l.volume_kg ?? 0) : 0,
          sleep: Number(l.sleep_hours ?? 0),
          steps: Number(l.steps ?? 0),
          weight: Number(l.weight_kg ?? 0),
        };
      }),
    [logs, chartDates, rangeWeeks]
  );

  const activePoint = useMemo(
    () => chartData.find((p) => p.date === activeDate) ?? null,
    [chartData, activeDate]
  );


  const save = async () => {
    if (!user || !athlete || readOnly) return;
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
      weight_kg: logs[d]?.weight_kg ?? null,
    }));
    const { error } = await supabase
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
  const showBrush = chartData.length > 14;
  const handleMove = (state: { activePayload?: { payload?: { date?: string } }[] } | null) => {
    const d = state?.activePayload?.[0]?.payload?.date;
    if (d && d !== activeDate) setActiveDate(d);
  };
  const handleLeave = () => setActiveDate(null);


  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {athlete?.full_name ?? "Atleta"}
            {readOnly && (
              <span className="inline-flex items-center gap-1 text-xs font-normal px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                <Eye className="h-3 w-3" /> Sola lettura
              </span>
            )}
          </DialogTitle>
          <DialogDescription>
            Registro settimanale: allenamenti, peso, sonno e passi.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => shiftWeek(-1)}>← Settimana</Button>
            <span className="text-sm text-muted-foreground">{weekLabel}</span>
            <Button variant="outline" size="sm" onClick={() => shiftWeek(1)}>Settimana →</Button>
          </div>
          <Button variant="outline" size="sm" onClick={() => setWeekStart(startOfWeek())}>Oggi</Button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
          <StatMini icon={Dumbbell} label="Giorni allenati" value={`${stats.trainedDays}/7`} />
          <StatMini icon={TrendingUp} label="Volume sett." value={`${stats.totalVolume.toLocaleString()} kg`} />
          <StatMini icon={Scale} label="Peso medio" value={stats.avgWeight ? `${stats.avgWeight.toFixed(1)} kg` : "—"} />
          <StatMini icon={Moon} label="Media sonno" value={`${stats.avgSleep.toFixed(1)} h`} />
          <StatMini icon={Footprints} label="Media passi" value={`${Math.round(stats.avgSteps).toLocaleString()}`} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Intervallo grafici</span>
            <div className="flex gap-1">
              {[1, 2, 4, 8, 12].map((w) => (
                <Button
                  key={w}
                  size="sm"
                  variant={rangeWeeks === w ? "default" : "outline"}
                  className="h-7 px-2.5 text-xs"
                  onClick={() => { setRangeWeeks(w); setActiveDate(null); }}
                >
                  {w === 1 ? "1 sett." : `${w} sett.`}
                </Button>
              ))}
            </div>
          </div>
          {activePoint ? (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-semibold">{activePoint.fullLabel}</span>
              <span className="text-muted-foreground">Vol. <span className="text-foreground font-medium">{activePoint.volume.toLocaleString()} kg</span></span>
              <span className="text-muted-foreground">Peso <span className="text-foreground font-medium">{activePoint.weight || "—"}</span></span>
              <span className="text-muted-foreground">Sonno <span className="text-foreground font-medium">{activePoint.sleep || "—"} h</span></span>
              <span className="text-muted-foreground">Passi <span className="text-foreground font-medium">{activePoint.steps.toLocaleString()}</span></span>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">Passa sui grafici per evidenziare un giorno</span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
          <ChartCard title="Volume allenamento (kg)">
            <BarChart data={chartData} onMouseMove={handleMove} onMouseLeave={handleLeave}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="day" fontSize={11} interval="preserveStartEnd" />
              <YAxis fontSize={11} />
              <Tooltip cursor={{ fill: "hsl(var(--muted))", opacity: 0.3 }} content={<DayTooltip unit=" kg" name="Volume" />} />
              <Bar dataKey="volume" radius={[4, 4, 0, 0]}>
                {chartData.map((p) => (
                  <Cell
                    key={p.date}
                    fill={p.date === activeDate ? "hsl(var(--chart-2))" : "hsl(var(--chart-1))"}
                    opacity={activeDate && p.date !== activeDate ? 0.45 : 1}
                  />
                ))}
              </Bar>
              {showBrush && <Brush dataKey="day" height={18} travellerWidth={8} stroke="hsl(var(--chart-1))" fill="hsl(var(--muted))" />}
            </BarChart>
          </ChartCard>
          <ChartCard title="Peso (kg)">
            <LineChart data={chartData} onMouseMove={handleMove} onMouseLeave={handleLeave}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="day" fontSize={11} interval="preserveStartEnd" />
              <YAxis fontSize={11} domain={["auto", "auto"]} />
              <Tooltip content={<DayTooltip unit=" kg" name="Peso" />} />
              {activePoint && <ReferenceLine x={activePoint.day} stroke="hsl(var(--chart-2))" strokeDasharray="3 3" />}
              <Line type="monotone" dataKey="weight" stroke="hsl(var(--chart-2))" strokeWidth={2} dot={{ r: 2.5 }} activeDot={{ r: 5 }} connectNulls />
              {showBrush && <Brush dataKey="day" height={18} travellerWidth={8} stroke="hsl(var(--chart-2))" fill="hsl(var(--muted))" />}
            </LineChart>
          </ChartCard>
          <ChartCard title="Ore di sonno">
            <BarChart data={chartData} onMouseMove={handleMove} onMouseLeave={handleLeave}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="day" fontSize={11} interval="preserveStartEnd" />
              <YAxis fontSize={11} />
              <Tooltip cursor={{ fill: "hsl(var(--muted))", opacity: 0.3 }} content={<DayTooltip unit=" h" name="Sonno" />} />
              <Bar dataKey="sleep" radius={[4, 4, 0, 0]}>
                {chartData.map((p) => (
                  <Cell
                    key={p.date}
                    fill={p.date === activeDate ? "hsl(var(--chart-2))" : "hsl(var(--chart-1))"}
                    opacity={activeDate && p.date !== activeDate ? 0.45 : 1}
                  />
                ))}
              </Bar>
              {showBrush && <Brush dataKey="day" height={18} travellerWidth={8} stroke="hsl(var(--chart-1))" fill="hsl(var(--muted))" />}
            </BarChart>
          </ChartCard>
          <ChartCard title="Passi giornalieri">
            <LineChart data={chartData} onMouseMove={handleMove} onMouseLeave={handleLeave}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="day" fontSize={11} interval="preserveStartEnd" />
              <YAxis fontSize={11} />
              <Tooltip content={<DayTooltip name="Passi" />} />
              {activePoint && <ReferenceLine x={activePoint.day} stroke="hsl(var(--chart-2))" strokeDasharray="3 3" />}
              <Line type="monotone" dataKey="steps" stroke="hsl(var(--chart-1))" strokeWidth={2} dot={{ r: 2.5 }} activeDot={{ r: 5 }} />
              {showBrush && <Brush dataKey="day" height={18} travellerWidth={8} stroke="hsl(var(--chart-1))" fill="hsl(var(--muted))" />}
            </LineChart>
          </ChartCard>
        </div>


        <div className="space-y-3">
          {dates.map((d, i) => {
            const log = logs[d] ?? emptyLog(d);
            return (
              <Card key={d} className="p-4 border-border/60">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm font-semibold">
                    {DAYS[i]} <span className="text-muted-foreground font-normal">· {d}</span>
                  </p>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={log.trained}
                      disabled={readOnly}
                      onCheckedChange={(v) => update(d, { trained: Boolean(v) })}
                    />
                    Allenato
                  </label>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Peso (kg)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      readOnly={readOnly}
                      value={log.weight_kg ?? ""}
                      onChange={(e) => update(d, { weight_kg: numOrNull(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Volume (kg)</Label>
                    <Input
                      type="number"
                      readOnly={readOnly}
                      disabled={!log.trained && !readOnly}
                      value={log.volume_kg ?? ""}
                      onChange={(e) => update(d, { volume_kg: numOrNull(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Sonno (h)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      readOnly={readOnly}
                      value={log.sleep_hours ?? ""}
                      onChange={(e) => update(d, { sleep_hours: numOrNull(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Passi</Label>
                    <Input
                      type="number"
                      readOnly={readOnly}
                      value={log.steps ?? ""}
                      onChange={(e) => update(d, { steps: numOrNull(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1 col-span-2 md:col-span-1">
                    <Label className="text-xs">Risultato sessione</Label>
                    <Textarea
                      rows={1}
                      readOnly={readOnly}
                      disabled={!log.trained && !readOnly}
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
          {!readOnly && (
            <Button onClick={save} disabled={saving || loading} className="gap-2">
              <Save className="h-4 w-4" /> {saving ? "Salvo..." : "Salva settimana"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function StatMini({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <Card className="p-3 border-border/60">
      <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1">
        <Icon className="h-3.5 w-3.5" /> {label}
      </div>
      <p className="text-lg font-semibold">{value}</p>
    </Card>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactElement }) {
  return (
    <Card className="p-4 border-border/60">
      <p className="text-xs text-muted-foreground font-medium mb-2">{title}</p>
      <div className="h-40">
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

type DayTooltipProps = {
  active?: boolean;
  payload?: { value?: number | string; payload: { fullLabel: string; volume: number } }[];
  name: string;
  unit?: string;
};

function DayTooltip({ active, payload, name, unit = "" }: DayTooltipProps) {
  if (!active || !payload?.length) return null;
  const p = payload[0];
  const row = p.payload;
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 shadow-md">
      <p className="text-xs font-semibold text-popover-foreground">{row.fullLabel}</p>
      <p className="text-xs text-muted-foreground mt-1">
        {name}: <span className="font-medium text-foreground">{Number(p.value ?? 0).toLocaleString()}{unit}</span>
      </p>
      {row.volume > 0 && name !== "Volume" && (
        <p className="text-[11px] text-muted-foreground">Volume: {row.volume.toLocaleString()} kg</p>
      )}
    </div>
  );
}
