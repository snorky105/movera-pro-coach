import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { fetchLegacyRoster } from "@/hooks/useLegacyRoster";
import { useLinkedAthletes } from "@/hooks/useLinkedAthletes";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { deliverFile } from "@/lib/download";
import { fetchLinkedAthletes, fetchLinkedLogs } from "@/lib/linkedExport";
import {
  buildDailyCsv,
  buildSummaryCsv,
  formatDateIt,
  getExportDateRange,
  safeFilePart,
  type CoachAthlete,
  type CoachDailyLog,
  type ExportRange,
} from "@/lib/coachExport";

type ExportScope = "roster" | "athlete";
type ExportContent = "summary" | "daily";
type ExportFormat = "csv" | "pdf";

type PreparedFile = {
  blob: Blob;
  filename: string;
  format: ExportFormat;
};

type CoachExportDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Atleti collegati, oppure il vecchio elenco manuale. */
  source: "linked" | "legacy";
};

const RANGE_LABELS: Record<ExportRange, string> = {
  "7": "Ultimi 7 giorni",
  "30": "Ultimi 30 giorni",
  "90": "Ultimi 90 giorni",
  "365": "Ultimi 12 mesi",
  all: "Tutto lo storico",
};

function getRangeLabel(range: ExportRange) {
  const { start, end } = getExportDateRange(range);
  if (!start || !end) return RANGE_LABELS[range];
  return `${RANGE_LABELS[range]} (${formatDateIt(start)} - ${formatDateIt(end)})`;
}

/** Registro tenuto a mano, del vecchio elenco. */
async function fetchLegacyLogs(athleteIds: string[], range: ExportRange) {
  const { start, end } = getExportDateRange(range);
  const result: CoachDailyLog[] = [];
  const pageSize = 1000;
  let offset = 0;

  while (true) {
    let query = supabase
      .from("athlete_daily_logs")
      .select("athlete_id, log_date, trained, volume_kg, session_result, sleep_hours, steps, weight_kg")
      .in("athlete_id", athleteIds)
      .order("log_date", { ascending: true });

    if (start) query = query.gte("log_date", start);
    if (end) query = query.lte("log_date", end);

    const { data, error } = await query.range(offset, offset + pageSize - 1);
    if (error) throw error;
    const batch = (data ?? []) as CoachDailyLog[];
    result.push(...batch);
    if (batch.length < pageSize) break;
    offset += pageSize;
  }

  return result;
}

export function CoachExportDialog({ open, onOpenChange, source }: CoachExportDialogProps) {
  const { user } = useAuth();
  const linked = useLinkedAthletes();
  const [athletes, setAthletes] = useState<CoachAthlete[]>([]);
  const [loading, setLoading] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [scope, setScope] = useState<ExportScope>("roster");
  const [athleteId, setAthleteId] = useState("");
  const [range, setRange] = useState<ExportRange>("30");
  const [content, setContent] = useState<ExportContent>("summary");
  const [format, setFormat] = useState<ExportFormat>("pdf");
  const [prepared, setPrepared] = useState<PreparedFile | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setScope("roster");
    setAthleteId("");
    setPrepared(null);
    setLoading(true);

    const request =
      source === "linked"
        ? fetchLinkedAthletes(linked.data?.athletes ?? [], linked.type === "coaching" ? "workout_plans" : "nutrition_plans")
        : fetchLegacyRoster(user!.id);
    request
      .then((rows) => {
        if (cancelled) return;
        setAthletes(rows);
        setAthleteId(rows[0]?.id ?? "");
      })
      .catch((e: Error) => {
        if (!cancelled) toast({ title: "Errore caricamento atleti", description: e.message, variant: "destructive" });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // Solo all'apertura: un aggiornamento in background non deve azzerare le scelte fatte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, source]);

  useEffect(() => {
    setPrepared(null);
  }, [scope, athleteId, range, content, format]);

  const selectedAthletes = useMemo(
    () => (scope === "athlete" ? athletes.filter((athlete) => athlete.id === athleteId) : athletes),
    [athletes, athleteId, scope],
  );

  const prepareExport = async () => {
    if (!selectedAthletes.length) {
      toast({ title: "Nessun atleta selezionato", description: "Seleziona un atleta.", variant: "destructive" });
      return;
    }

    setPreparing(true);
    setPrepared(null);
    try {
      const ids = selectedAthletes.map((athlete) => athlete.id);
      const { start, end } = getExportDateRange(range);
      const logs = source === "linked" ? await fetchLinkedLogs(ids, start, end) : await fetchLegacyLogs(ids, range);
      if (content === "daily" && !logs.length) {
        toast({
          title: "Nessun dato nel periodo",
          description: "Prova ad ampliare il periodo oppure scegli il riepilogo statistiche.",
          variant: "destructive",
        });
        return;
      }

      const date = new Date().toISOString().slice(0, 10);
      const scopeName = scope === "athlete" ? safeFilePart(selectedAthletes[0].full_name) : "atleti";
      const contentName = content === "summary" ? "riepilogo" : "registro-giornaliero";
      const filename = `movera-${contentName}-${scopeName}-${date}.${format}`;
      let blob: Blob;

      if (format === "csv") {
        const csv = content === "summary"
          ? buildSummaryCsv(selectedAthletes, logs)
          : buildDailyCsv(selectedAthletes, logs);
        blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      } else {
        const { buildDailyPdf, buildSummaryPdf } = await import("@/lib/coachExportPdf");
        blob = content === "summary"
          ? buildSummaryPdf(selectedAthletes, logs, getRangeLabel(range))
          : buildDailyPdf(selectedAthletes, logs, getRangeLabel(range));
      }

      setPrepared({ blob, filename, format });
      toast({ title: "Export pronto", description: "Ora puoi scaricare il file sul tuo dispositivo." });
    } catch (error) {
      toast({
        title: "Errore durante l'export",
        description: error instanceof Error ? error.message : "Riprova tra qualche istante.",
        variant: "destructive",
      });
    } finally {
      setPreparing(false);
    }
  };

  const downloadPrepared = async () => {
    if (!prepared) return;
    await deliverFile(prepared.blob, prepared.filename);
    toast({ title: "Download avviato", description: prepared.filename });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Download className="h-5 w-5 text-primary" /> Esporta dati e statistiche
          </DialogTitle>
          <DialogDescription>
            {source === "linked"
              ? "Allenamenti registrati e check-in condivisi dai tuoi atleti collegati."
              : "Dati del vecchio elenco manuale."}{" "}
            Il PDF di riepilogo include grafici e registro giornaliero.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Caricamento atleti...
          </div>
        ) : athletes.length === 0 ? (
          <div className="rounded-xl border border-border bg-muted/30 p-8 text-center">
            <Database className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
            <p className="font-medium">Nessun atleta</p>
            <p className="mt-1 text-sm text-muted-foreground">Serve almeno un atleta collegato per creare un export.</p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-2">
              <Label>Chi vuoi esportare?</Label>
              <RadioGroup value={scope} onValueChange={(value) => setScope(value as ExportScope)} className="grid grid-cols-2 gap-3">
                <Label htmlFor="export-roster" className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-card p-3 font-normal">
                  <RadioGroupItem id="export-roster" value="roster" />
                  <span><span className="block text-sm font-medium">Tutti gli atleti</span><span className="text-xs text-muted-foreground">{athletes.length} atleti</span></span>
                </Label>
                <Label htmlFor="export-athlete" className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-card p-3 font-normal">
                  <RadioGroupItem id="export-athlete" value="athlete" />
                  <span><span className="block text-sm font-medium">Singolo atleta</span><span className="text-xs text-muted-foreground">Report individuale</span></span>
                </Label>
              </RadioGroup>
            </div>

            {scope === "athlete" && (
              <div className="space-y-2">
                <Label htmlFor="export-athlete-select">Atleta</Label>
                <Select value={athleteId} onValueChange={setAthleteId}>
                  <SelectTrigger id="export-athlete-select"><SelectValue placeholder="Seleziona un atleta" /></SelectTrigger>
                  <SelectContent>
                    {athletes.map((athlete) => <SelectItem key={athlete.id} value={athlete.id}>{athlete.full_name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="export-range">Periodo</Label>
                <Select value={range} onValueChange={(value) => setRange(value as ExportRange)}>
                  <SelectTrigger id="export-range"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(RANGE_LABELS) as ExportRange[]).map((value) => (
                      <SelectItem key={value} value={value}>{RANGE_LABELS[value]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="export-content">Contenuto</Label>
                <Select value={content} onValueChange={(value) => setContent(value as ExportContent)}>
                  <SelectTrigger id="export-content"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="summary">Riepilogo statistiche</SelectItem>
                    <SelectItem value="daily">Solo registro giornaliero</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Formato file</Label>
              <RadioGroup value={format} onValueChange={(value) => setFormat(value as ExportFormat)} className="grid grid-cols-2 gap-3">
                <Label htmlFor="export-pdf" className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-card p-3 font-normal">
                  <RadioGroupItem id="export-pdf" value="pdf" />
                  <FileText className="h-5 w-5 text-accent" />
                  <span><span className="block text-sm font-medium">PDF</span><span className="text-xs text-muted-foreground">Report da condividere</span></span>
                </Label>
                <Label htmlFor="export-csv" className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-card p-3 font-normal">
                  <RadioGroupItem id="export-csv" value="csv" />
                  <FileSpreadsheet className="h-5 w-5 text-primary" />
                  <span><span className="block text-sm font-medium">CSV</span><span className="text-xs text-muted-foreground">Per Excel e fogli di calcolo</span></span>
                </Label>
              </RadioGroup>
            </div>

            <div className="rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              {selectedAthletes.length} atleti selezionati · {getRangeLabel(range)}
            </div>

            {prepared && (
              <div className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary-soft/40 p-4 sm:flex-row sm:items-center">
                <CheckCircle2 className="h-6 w-6 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">Il tuo {prepared.format.toUpperCase()} è pronto</p>
                  <p className="truncate text-xs text-muted-foreground">{prepared.filename} · {Math.max(1, Math.round(prepared.blob.size / 1024))} KB</p>
                </div>
                <Button type="button" onClick={downloadPrepared} className="gap-2">
                  <Download className="h-4 w-4" /> Scarica file
                </Button>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Chiudi</Button>
          {!loading && athletes.length > 0 && (
            <Button type="button" onClick={prepareExport} disabled={preparing || !selectedAthletes.length} className="gap-2">
              {preparing ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              {preparing ? "Preparazione..." : prepared ? "Prepara di nuovo" : `Prepara ${format.toUpperCase()}`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
