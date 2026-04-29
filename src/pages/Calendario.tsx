import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChevronLeft, ChevronRight, Video, MapPin } from "lucide-react";

const days = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
const hours = ["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00"];

interface Slot { day: number; hour: number; duration: number; client: string; type: string; mode: "studio" | "video"; color: "primary" | "accent"; }

const slots: Slot[] = [
  { day: 0, hour: 0, duration: 1, client: "Marco B.", type: "Push", mode: "studio", color: "primary" },
  { day: 0, hour: 6, duration: 1, client: "Sara M.", type: "Forza", mode: "studio", color: "primary" },
  { day: 1, hour: 2, duration: 1, client: "Giulia R.", type: "Check-in", mode: "video", color: "accent" },
  { day: 1, hour: 9, duration: 1, client: "Andrea C.", type: "Pull", mode: "studio", color: "primary" },
  { day: 2, hour: 1, duration: 1, client: "Davide R.", type: "Conditioning", mode: "video", color: "accent" },
  { day: 2, hour: 5, duration: 1, client: "Elena F.", type: "Lower", mode: "studio", color: "primary" },
  { day: 3, hour: 3, duration: 1, client: "Marco B.", type: "Pull", mode: "studio", color: "primary" },
  { day: 3, hour: 8, duration: 1, client: "Chiara R.", type: "5/3/1", mode: "studio", color: "primary" },
  { day: 4, hour: 0, duration: 1, client: "Sara M.", type: "Squat day", mode: "studio", color: "primary" },
  { day: 4, hour: 7, duration: 1, client: "Giulia R.", type: "Upper", mode: "studio", color: "primary" },
  { day: 5, hour: 2, duration: 1, client: "Andrea C.", type: "Legs", mode: "studio", color: "primary" },
];

export default function Calendario() {
  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader
        eyebrow="Agenda"
        title="Calendario sessioni"
        description="Gestisci appuntamenti, check-in settimanali e videocall con i tuoi atleti."
      >
        <Button variant="outline">Disponibilità</Button>
        <Button className="bg-primary hover:bg-primary/90">Nuovo appuntamento</Button>
      </PageHeader>

      <Card className="shadow-soft border-border/60 overflow-hidden">
        <div className="p-5 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="outline" size="icon" className="h-9 w-9">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <h2 className="font-display text-2xl font-semibold text-foreground">Maggio 2026 · Settimana 20</h2>
            <Button variant="outline" size="icon" className="h-9 w-9">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex items-center gap-1 bg-muted p-1 rounded-lg">
            {["Giorno", "Settimana", "Mese"].map((v, i) => (
              <button
                key={v}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-base ${
                  i === 1 ? "bg-card text-foreground shadow-soft" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[900px]">
            {/* Header days */}
            <div className="grid grid-cols-[60px_repeat(7,1fr)] border-b border-border bg-muted/30">
              <div />
              {days.map((d, i) => (
                <div key={d} className="p-3 text-center border-l border-border">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground font-medium">{d}</p>
                  <p className={`font-display text-xl font-semibold mt-0.5 ${i === 2 ? "text-accent" : "text-foreground"}`}>
                    {18 + i}
                  </p>
                </div>
              ))}
            </div>

            {/* Grid */}
            <div className="relative">
              {hours.map((h, hi) => (
                <div key={h} className="grid grid-cols-[60px_repeat(7,1fr)] border-b border-border/60 last:border-0">
                  <div className="p-2 text-right pr-3">
                    <p className="text-[11px] text-muted-foreground tabular-nums">{h}</p>
                  </div>
                  {days.map((_, di) => {
                    const slot = slots.find((s) => s.day === di && s.hour === hi);
                    return (
                      <div key={di} className="border-l border-border/60 h-16 relative hover:bg-muted/30 transition-base">
                        {slot && (
                          <div
                            className={`absolute inset-1 rounded-lg p-2 cursor-pointer transition-base hover:shadow-soft ${
                              slot.color === "accent"
                                ? "bg-accent-soft border-l-[3px] border-accent"
                                : "bg-primary-soft border-l-[3px] border-primary"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <p className={`text-[11px] font-semibold truncate ${slot.color === "accent" ? "text-accent" : "text-primary"}`}>
                                {slot.client}
                              </p>
                              {slot.mode === "video" ? (
                                <Video className="h-2.5 w-2.5 text-accent shrink-0" />
                              ) : (
                                <MapPin className="h-2.5 w-2.5 text-primary shrink-0" />
                              )}
                            </div>
                            <p className="text-[10px] text-muted-foreground truncate mt-0.5">{slot.type}</p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <div className="flex items-center gap-4 mt-4 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <div className="h-3 w-3 rounded bg-primary-soft border-l-[3px] border-primary" /> In studio
        </div>
        <div className="flex items-center gap-1.5">
          <div className="h-3 w-3 rounded bg-accent-soft border-l-[3px] border-accent" /> Video call
        </div>
      </div>
    </div>
  );
}
