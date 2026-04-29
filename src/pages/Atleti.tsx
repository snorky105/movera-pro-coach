import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Search, Filter, MoreHorizontal, MessageCircle } from "lucide-react";

const athletes = [
  { name: "Marco Bianchi", initials: "MB", goal: "Definizione", plan: "Push/Pull/Legs", coach: "Forza", status: "Attivo", lastSession: "Oggi", adherence: 92 },
  { name: "Giulia Rossi", initials: "GR", goal: "Ricomposizione", plan: "Upper/Lower", coach: "Nutrizione", status: "Attivo", lastSession: "Ieri", adherence: 88 },
  { name: "Andrea Conti", initials: "AC", goal: "Massa", plan: "Bro split", coach: "Hypertrophy", status: "Attivo", lastSession: "2 giorni", adherence: 76 },
  { name: "Sara Moretti", initials: "SM", goal: "Performance", plan: "Powerbuilding", coach: "Forza", status: "Attivo", lastSession: "Oggi", adherence: 95 },
  { name: "Davide Russo", initials: "DR", goal: "Conditioning", plan: "Full body", coach: "Atletica", status: "In pausa", lastSession: "1 sett", adherence: 64 },
  { name: "Elena Ferrari", initials: "EF", goal: "Definizione", plan: "Upper/Lower", coach: "Nutrizione", status: "Attivo", lastSession: "Ieri", adherence: 90 },
  { name: "Luca Greco", initials: "LG", goal: "Massa", plan: "PPL", coach: "Hypertrophy", status: "Nuovo", lastSession: "—", adherence: 0 },
  { name: "Chiara Romano", initials: "CR", goal: "Performance", plan: "5/3/1", coach: "Forza", status: "Attivo", lastSession: "Oggi", adherence: 84 },
];

const statusStyles: Record<string, string> = {
  "Attivo": "bg-primary-soft text-primary border-0",
  "In pausa": "bg-muted text-muted-foreground border-0",
  "Nuovo": "bg-accent-soft text-accent border-0",
};

export default function Atleti() {
  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader
        eyebrow="Roster"
        title="I tuoi atleti"
        description="Gestisci i clienti, monitora aderenza e accedi rapidamente a schede e piani."
      >
        <Button variant="outline">Importa CSV</Button>
        <Button className="bg-primary hover:bg-primary/90">Aggiungi atleta</Button>
      </PageHeader>

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Cerca per nome, obiettivo..." className="pl-9 bg-card" />
        </div>
        <Button variant="outline" className="gap-2">
          <Filter className="h-4 w-4" /> Filtri
        </Button>
        <div className="flex gap-2 ml-auto">
          {["Tutti", "Attivi", "Nuovi", "In pausa"].map((t, i) => (
            <Badge
              key={t}
              variant="secondary"
              className={i === 0 ? "bg-primary text-primary-foreground hover:bg-primary cursor-pointer" : "bg-muted hover:bg-muted/80 cursor-pointer"}
            >
              {t}
            </Badge>
          ))}
        </div>
      </div>

      <Card className="shadow-soft border-border/60 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted/40 border-b border-border">
              <tr className="text-left">
                <th className="text-xs uppercase tracking-wider text-muted-foreground font-medium px-6 py-3.5">Atleta</th>
                <th className="text-xs uppercase tracking-wider text-muted-foreground font-medium px-4 py-3.5">Obiettivo</th>
                <th className="text-xs uppercase tracking-wider text-muted-foreground font-medium px-4 py-3.5">Programma</th>
                <th className="text-xs uppercase tracking-wider text-muted-foreground font-medium px-4 py-3.5">Stato</th>
                <th className="text-xs uppercase tracking-wider text-muted-foreground font-medium px-4 py-3.5">Ultima sessione</th>
                <th className="text-xs uppercase tracking-wider text-muted-foreground font-medium px-4 py-3.5">Aderenza</th>
                <th className="px-4 py-3.5"></th>
              </tr>
            </thead>
            <tbody>
              {athletes.map((a) => (
                <tr key={a.name} className="border-b border-border/60 last:border-0 hover:bg-muted/30 transition-base group">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-9 w-9">
                        <AvatarFallback className="bg-primary-soft text-primary text-xs font-medium">
                          {a.initials}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="text-sm font-medium text-foreground">{a.name}</p>
                        <p className="text-xs text-muted-foreground">{a.coach}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4 text-sm text-foreground">{a.goal}</td>
                  <td className="px-4 py-4 text-sm text-muted-foreground">{a.plan}</td>
                  <td className="px-4 py-4">
                    <Badge className={statusStyles[a.status]}>{a.status}</Badge>
                  </td>
                  <td className="px-4 py-4 text-sm text-muted-foreground tabular-nums">{a.lastSession}</td>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-2 min-w-[100px]">
                      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full transition-base"
                          style={{ width: `${a.adherence}%` }}
                        />
                      </div>
                      <span className="text-xs text-muted-foreground tabular-nums w-8 text-right">{a.adherence}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-base">
                      <Button variant="ghost" size="icon" className="h-8 w-8">
                        <MessageCircle className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
