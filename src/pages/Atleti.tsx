import { useEffect, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Search, Filter, MoreHorizontal, MessageCircle, Download } from "lucide-react";
import { CoachExportDialog } from "@/components/CoachExportDialog";
import { AddAthleteDialog } from "@/components/AddAthleteDialog";
import { AthleteDetailDialog } from "@/components/AthleteDetailDialog";
import { supabase } from "@/integrations/supabase/client";
import { TeamRoster } from "@/components/TeamRoster";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/useAuth";
import { ROLE_HOME } from "@/lib/roles";
import { toast } from "@/hooks/use-toast";

type Athlete = {
  id: string;
  full_name: string;
  email: string | null;
  goal: string | null;
  program: string | null;
  status: string;
  notes: string | null;
};

const statusStyles: Record<string, string> = {
  "Attivo": "bg-primary-soft text-primary border-0",
  "In pausa": "bg-muted text-muted-foreground border-0",
  "Nuovo": "bg-accent-soft text-accent border-0",
};

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join("") || "?";

export default function Atleti() {
  const { activeRole } = useAuth();
  const isNutritionist = activeRole === "nutrizionista";

  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader
        eyebrow="Roster"
        title="I tuoi atleti"
        description="Invita gli atleti, segui i loro dati condivisi e apri la scheda di ognuno."
      />
      <Tabs defaultValue="team">
        <TabsList className="mb-6">
          <TabsTrigger value="team">Atleti collegati</TabsTrigger>
          <TabsTrigger value="manuale">Roster manuale</TabsTrigger>
        </TabsList>
        <TabsContent value="team">
          <TeamRoster
            type={isNutritionist ? "nutrition" : "coaching"}
            basePath={ROLE_HOME[isNutritionist ? "nutrizionista" : "coach"]}
          />
        </TabsContent>
        <TabsContent value="manuale">
          <ManualRoster />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** Anagrafica tenuta a mano dal professionista (tabella `athletes`), senza account collegato. */
function ManualRoster() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("Tutti");
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Athlete | null>(null);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("athletes")
      .select("id, full_name, email, goal, program, status, notes")
      .order("created_at", { ascending: false });
    setLoading(false);
    if (error) {
      toast({ title: "Errore caricamento", description: error.message, variant: "destructive" });
      return;
    }
    setAthletes((data ?? []) as Athlete[]);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [user?.id]);

  const filtered = athletes.filter((a) => {
    if (statusFilter !== "Tutti" && a.status !== statusFilter) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      a.full_name.toLowerCase().includes(q) ||
      (a.goal ?? "").toLowerCase().includes(q) ||
      (a.email ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <div className="flex flex-wrap justify-end gap-2 mb-6">
        <Button variant="outline" className="gap-2" onClick={() => setExportOpen(true)}>
          <Download className="h-4 w-4" /> Esporta dati
        </Button>
        <Button variant="outline">Importa CSV</Button>
        <Button className="bg-primary hover:bg-primary/90" onClick={() => setOpen(true)}>Aggiungi atleta</Button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Cerca per nome, obiettivo..."
            className="pl-9 bg-card"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Button variant="outline" className="gap-2">
          <Filter className="h-4 w-4" /> Filtri
        </Button>
        <div className="flex gap-2 ml-auto">
          {["Tutti", "Attivo", "Nuovo", "In pausa"].map((t) => (
            <Badge
              key={t}
              variant="secondary"
              onClick={() => setStatusFilter(t)}
              className={
                statusFilter === t
                  ? "bg-primary text-primary-foreground hover:bg-primary cursor-pointer"
                  : "bg-muted hover:bg-muted/80 cursor-pointer"
              }
            >
              {t === "Attivo" ? "Attivi" : t === "Nuovo" ? "Nuovi" : t}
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
                <th className="text-xs uppercase tracking-wider text-muted-foreground font-medium px-4 py-3.5">Email</th>
                <th className="px-4 py-3.5"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-sm text-muted-foreground">
                    {loading ? "Caricamento..." : "Nessun atleta nel roster. Clicca \"Aggiungi atleta\" per iniziare."}
                  </td>
                </tr>
              )}
              {filtered.map((a) => (
                <tr key={a.id} onClick={() => setSelected(a)} className="border-b border-border/60 last:border-0 hover:bg-muted/30 transition-base group cursor-pointer">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-9 w-9">
                        <AvatarFallback className="bg-primary-soft text-primary text-xs font-medium">
                          {initialsOf(a.full_name)}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="text-sm font-medium text-foreground">{a.full_name}</p>
                        {a.notes && <p className="text-xs text-muted-foreground line-clamp-1">{a.notes}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4 text-sm text-foreground">{a.goal ?? "—"}</td>
                  <td className="px-4 py-4 text-sm text-muted-foreground">{a.program ?? "—"}</td>
                  <td className="px-4 py-4">
                    <Badge className={statusStyles[a.status] ?? statusStyles["Attivo"]}>{a.status}</Badge>
                  </td>
                  <td className="px-4 py-4 text-sm text-muted-foreground">{a.email ?? "—"}</td>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-base" onClick={(e) => e.stopPropagation()}>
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

      <CoachExportDialog open={exportOpen} onOpenChange={setExportOpen} />
      <AddAthleteDialog open={open} onOpenChange={setOpen} onCreated={load} />
      <AthleteDetailDialog athlete={selected} open={!!selected} onOpenChange={(v) => !v && setSelected(null)} />
    </div>
  );
}
