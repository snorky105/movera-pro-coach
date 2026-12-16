import { useEffect, useMemo, useState } from "react";
import { Users, Shield, Dumbbell, Activity, Search, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import type { AppRole } from "@/lib/roles";
import { ActivityLog } from "@/components/ActivityLog";
import { AppErrors } from "@/components/AppErrors";
import { ClosedAssignments } from "@/components/ClosedAssignments";
import { SponsorshipAdmin } from "@/components/SponsorshipAdmin";
import { UserRolesEditor } from "@/components/UserRolesEditor";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type ProfileRow = { id: string; full_name: string | null; created_at: string };
type RoleRow = { id: string; user_id: string; role: AppRole };
type AthleteRow = {
  id: string;
  coach_id: string;
  full_name: string;
  email: string | null;
  goal: string | null;
  program: string | null;
  status: string;
  created_at: string;
};
type ExerciseRow = { id: string; user_id: string; name: string; muscle_group: string };
type LogRow = {
  id: string;
  athlete_id: string;
  coach_id: string;
  log_date: string;
  trained: boolean;
  volume_kg: number | null;
  weight_kg: number | null;
  sleep_hours: number | null;
  steps: number | null;
};

export default function Admin() {
  const { user, refreshAccount } = useAuth();
  const [loading, setLoading] = useState(true);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [athletes, setAthletes] = useState<AthleteRow[]>([]);
  const [exercises, setExercises] = useState<ExerciseRow[]>([]);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [query, setQuery] = useState("");

  const load = async () => {
    setLoading(true);
    const [p, r, a, e, l] = await Promise.all([
      supabase.from("profiles").select("id, full_name, created_at").order("created_at"),
      supabase.from("user_roles").select("id, user_id, role"),
      supabase.from("athletes").select("*").order("created_at", { ascending: false }),
      supabase.from("custom_exercises").select("id, user_id, name, muscle_group").order("name"),
      supabase
        .from("athlete_daily_logs")
        .select("*")
        .order("log_date", { ascending: false })
        .limit(200),
    ]);
    setProfiles((p.data as ProfileRow[]) ?? []);
    setRoles((r.data as RoleRow[]) ?? []);
    setAthletes((a.data as AthleteRow[]) ?? []);
    setExercises((e.data as ExerciseRow[]) ?? []);
    setLogs((l.data as LogRow[]) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const nameOf = (id: string) =>
    profiles.find((p) => p.id === id)?.full_name || id.slice(0, 8);

  const rolesByUser = useMemo(() => {
    const map = new Map<string, RoleRow[]>();
    roles.forEach((r) => map.set(r.user_id, [...(map.get(r.user_id) ?? []), r]));
    return map;
  }, [roles]);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter((p) => (p.full_name ?? "").toLowerCase().includes(q));
  }, [profiles, query]);

  const handleRolesChanged = async (userId: string) => {
    const { data } = await supabase.from("user_roles").select("id, user_id, role");
    if (data) setRoles(data);
    if (userId === user?.id) refreshAccount(); // aggiorna subito il proprio RoleSwitcher
  };

  /** Utenti con almeno uno dei ruoli: chi li ha entrambi conta una volta. */
  const countRoles = (...wanted: AppRole[]) =>
    new Set(roles.filter((r) => wanted.includes(r.role)).map((r) => r.user_id)).size;

  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader
        eyebrow="Amministrazione"
        title="Pannello admin"
        description="Utenti e ruoli, vetrina, registro attività ed errori della piattaforma."
      >
        <Button variant="outline" onClick={load} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Aggiorna
        </Button>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard label="Utenti registrati" value={String(profiles.length)} icon={Users} />
        <StatCard label="Atleti" value={String(countRoles("atleta"))} icon={Activity} />
        <StatCard label="Coach e nutrizionisti" value={String(countRoles("coach", "nutrizionista"))} icon={Shield} />
        <StatCard label="Esercizi custom" value={String(exercises.length)} icon={Dumbbell} />
      </div>

      <Tabs defaultValue="utenti">
        {/* Le schede sono tante: su schermi stretti vanno a capo. */}
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="utenti">Utenti e ruoli</TabsTrigger>
          <TabsTrigger value="esercizi">Esercizi</TabsTrigger>
          <TabsTrigger value="inviti">Inviti chiusi</TabsTrigger>
          <TabsTrigger value="vetrina">Vetrina</TabsTrigger>
          <TabsTrigger value="attivita">Registro attività</TabsTrigger>
          <TabsTrigger value="errori">Errori app</TabsTrigger>
          {/* Dati inseriti a mano prima dei collegamenti tra account. */}
          {athletes.length > 0 && <TabsTrigger value="atleti">Vecchi elenchi atleti</TabsTrigger>}
          {logs.length > 0 && <TabsTrigger value="log">Vecchi log allenamenti</TabsTrigger>}
        </TabsList>

        <TabsContent value="errori" className="mt-6">
          <AppErrors />
        </TabsContent>

        <TabsContent value="attivita" className="mt-6">
          <ActivityLog all />
        </TabsContent>

        <TabsContent value="vetrina" className="mt-6">
          <SponsorshipAdmin />
        </TabsContent>

        <TabsContent value="inviti" className="mt-6">
          <ClosedAssignments />
        </TabsContent>

        <TabsContent value="utenti" className="mt-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4">
              <CardTitle className="text-lg">Utenti ({filteredUsers.length})</CardTitle>
              <div className="relative w-64 max-w-full">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder="Cerca utente..."
                  value={query}
                  onChange={(ev) => setQuery(ev.target.value)}
                />
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Ruoli</TableHead>
                    <TableHead>Registrato</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUsers.map((p) => {
                    const userRoles = rolesByUser.get(p.id) ?? [];
                    return (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">
                          {p.full_name || "—"}
                          {p.id === user?.id && (
                            <span className="text-muted-foreground text-xs ml-2">(tu)</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <UserRolesEditor
                            userId={p.id}
                            userName={nameOf(p.id)}
                            roles={userRoles.map((r) => r.role)}
                            isSelf={p.id === user?.id}
                            onChanged={() => handleRolesChanged(p.id)}
                          />
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {new Date(p.created_at).toLocaleDateString("it-IT")}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="atleti" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Tutti gli atleti ({athletes.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Atleta</TableHead>
                    <TableHead>Coach</TableHead>
                    <TableHead>Obiettivo</TableHead>
                    <TableHead>Programma</TableHead>
                    <TableHead>Stato</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {athletes.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-medium">{a.full_name}</TableCell>
                      <TableCell className="text-muted-foreground">{nameOf(a.coach_id)}</TableCell>
                      <TableCell>{a.goal || "—"}</TableCell>
                      <TableCell>{a.program || "—"}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{a.status}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="esercizi" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Esercizi custom ({exercises.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Esercizio</TableHead>
                    <TableHead>Gruppo muscolare</TableHead>
                    <TableHead>Creato da</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {exercises.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="font-medium">{e.name}</TableCell>
                      <TableCell>{e.muscle_group}</TableCell>
                      <TableCell className="text-muted-foreground">{nameOf(e.user_id)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="log" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Ultimi log ({logs.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Atleta</TableHead>
                    <TableHead>Allenato</TableHead>
                    <TableHead>Volume</TableHead>
                    <TableHead>Peso</TableHead>
                    <TableHead>Sonno</TableHead>
                    <TableHead>Passi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>{new Date(l.log_date).toLocaleDateString("it-IT")}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {athletes.find((a) => a.id === l.athlete_id)?.full_name ??
                          l.athlete_id.slice(0, 8)}
                      </TableCell>
                      <TableCell>{l.trained ? "Sì" : "No"}</TableCell>
                      <TableCell>{l.volume_kg ?? "—"}</TableCell>
                      <TableCell>{l.weight_kg ?? "—"}</TableCell>
                      <TableCell>{l.sleep_hours ?? "—"}</TableCell>
                      <TableCell>{l.steps ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
