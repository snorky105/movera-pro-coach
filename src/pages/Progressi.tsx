import { useRef, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { TrendingDown, TrendingUp, Camera, Ruler } from "lucide-react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid, BarChart, Bar } from "recharts";
import { NewMeasurementDialog, type MeasurementEntry } from "@/components/NewMeasurementDialog";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import { toast } from "sonner";

const initialWeight = [
  { d: "1/4", v: 82.4 }, { d: "8/4", v: 81.9 }, { d: "15/4", v: 81.3 },
  { d: "22/4", v: 80.8 }, { d: "29/4", v: 80.2 }, { d: "6/5", v: 79.7 },
  { d: "13/5", v: 79.3 }, { d: "20/5", v: 78.9 },
];

const prs = [
  { ex: "Squat", v: 140, prev: 130 },
  { ex: "Panca", v: 105, prev: 100 },
  { ex: "Stacco", v: 180, prev: 170 },
  { ex: "Military", v: 65, prev: 62 },
  { ex: "Trazioni", v: 25, prev: 20 },
];

const initialMeasures = [
  { name: "Petto", key: "petto", value: 108, delta: -1.2 },
  { name: "Vita", key: "vita", value: 84, delta: -3.5 },
  { name: "Fianchi", key: "fianchi", value: 98, delta: -2.0 },
  { name: "Braccio", key: "braccio", value: 39, delta: 0.5 },
  { name: "Coscia", key: "coscia", value: 60, delta: -1.5 },
  { name: "Polpaccio", key: "polpaccio", value: 38, delta: 0 },
];

export default function Progressi() {
  const reportRef = useRef<HTMLDivElement>(null);
  const [weight, setWeight] = useState(initialWeight);
  const [measures, setMeasures] = useState(initialMeasures);
  const [exporting, setExporting] = useState(false);

  const handleNewMeasurement = (m: MeasurementEntry) => {
    const d = new Date(m.date);
    const label = `${d.getDate()}/${d.getMonth() + 1}`;
    setWeight((prev) => [...prev, { d: label, v: m.weight }]);
    setMeasures((prev) =>
      prev.map((row) => {
        const v = (m as any)[row.key];
        if (typeof v === "number") {
          return { ...row, delta: +(v - row.value).toFixed(1), value: v };
        }
        return row;
      }),
    );
  };

  const exportPdf = async () => {
    if (!reportRef.current) return;
    setExporting(true);
    try {
      const canvas = await html2canvas(reportRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: getComputedStyle(document.body).backgroundColor || "#ffffff",
        logging: false,
      });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");
      const pageWidth = 210;
      const pageHeight = 297;
      const imgWidth = pageWidth;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;
      let position = 0;
      pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }
      pdf.save(`progressi-${new Date().toISOString().slice(0, 10)}.pdf`);
      toast.success("PDF esportato");
    } catch (e) {
      console.error(e);
      toast.error("Errore durante l'esportazione");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader
        eyebrow="Misurazioni"
        title="Progressi e misure"
        description="Visualizza l'evoluzione di peso, circonferenze, PR e foto progresso dei tuoi atleti."
      >
        <Button variant="outline" onClick={exportPdf} disabled={exporting}>
          {exporting ? "Esporto..." : "Esporta PDF"}
        </Button>
        <NewMeasurementDialog
          onCreated={handleNewMeasurement}
          trigger={<Button className="bg-primary hover:bg-primary/90">Nuova misurazione</Button>}
        />
      </PageHeader>

      <div ref={reportRef}>
        <Card className="p-5 shadow-soft border-border/60 mb-6 flex items-center gap-4">
          <Avatar className="h-12 w-12">
            <AvatarFallback className="bg-primary-soft text-primary font-medium">MB</AvatarFallback>
          </Avatar>
          <div className="flex-1">
            <p className="font-display text-xl font-semibold text-foreground">Marco Bianchi</p>
            <p className="text-sm text-muted-foreground">Cut · Obiettivo 75kg · Iniziato 1 Aprile</p>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Peso perso</p>
            <p className="font-display text-2xl font-semibold text-success">-3.5 kg</p>
          </div>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          <Card className="lg:col-span-2 p-6 shadow-soft border-border/60">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="font-display text-xl font-semibold text-foreground">Andamento peso</h3>
                <p className="text-sm text-muted-foreground mt-0.5">Pesate settimanali</p>
              </div>
              <div className="flex items-center gap-1.5 text-sm text-success">
                <TrendingDown className="h-4 w-4" />
                <span className="font-medium">-3.5 kg</span>
                <span className="text-muted-foreground text-xs">in 8 settimane</span>
              </div>
            </div>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weight} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="d" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} domain={['dataMin - 0.5', 'dataMax + 0.5']} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: "12px", fontSize: "12px" }} />
                  <Line type="monotone" dataKey="v" stroke="hsl(var(--primary))" strokeWidth={2.5} dot={{ r: 4, fill: "hsl(var(--primary))" }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-6 shadow-soft border-border/60">
            <div className="flex items-center gap-2 mb-5">
              <TrendingUp className="h-5 w-5 text-accent" />
              <h3 className="font-display text-xl font-semibold text-foreground">Personal Record</h3>
            </div>
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={prs} layout="vertical" margin={{ top: 0, right: 20, left: 0, bottom: 0 }}>
                  <XAxis type="number" hide />
                  <YAxis dataKey="ex" type="category" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} width={70} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: "12px", fontSize: "12px" }} />
                  <Bar dataKey="prev" fill="hsl(var(--muted))" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="v" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-6 shadow-soft border-border/60">
            <div className="flex items-center gap-2 mb-5">
              <Ruler className="h-5 w-5 text-primary" />
              <h3 className="font-display text-xl font-semibold text-foreground">Circonferenze (cm)</h3>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {measures.map((m) => (
                <div key={m.name} className="p-4 rounded-xl bg-muted/40 border border-border/60">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-1">{m.name}</p>
                  <p className="font-display text-2xl font-semibold text-foreground tabular-nums">{m.value}</p>
                  {m.delta !== 0 && (
                    <Badge variant="secondary" className={`mt-1 border-0 text-[10px] ${m.delta < 0 ? "bg-primary-soft text-primary" : "bg-accent-soft text-accent"}`}>
                      {m.delta > 0 ? "+" : ""}{m.delta} cm
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-6 shadow-soft border-border/60">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <Camera className="h-5 w-5 text-accent" />
                <h3 className="font-display text-xl font-semibold text-foreground">Foto progresso</h3>
              </div>
              <Button variant="ghost" size="sm" className="text-primary">Galleria</Button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {["Settimana 1", "Settimana 4", "Settimana 8"].map((w) => (
                <div key={w} className="space-y-2">
                  <div className="aspect-[3/4] rounded-xl bg-gradient-to-br from-muted to-secondary border border-border/60 flex items-center justify-center">
                    <Camera className="h-6 w-6 text-muted-foreground/50" />
                  </div>
                  <p className="text-xs text-center text-muted-foreground">{w}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
