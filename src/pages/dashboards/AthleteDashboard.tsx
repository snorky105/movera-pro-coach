import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, Search, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { TodayCard } from "@/components/agenda/TodayCard";
import { AccessNotice } from "@/components/payments/AccessNotice";
import { GettingStarted } from "@/components/GettingStarted";
import { MorningCheckIn } from "@/components/MorningCheckIn";
import { PageHeader } from "@/components/PageHeader";
import { TodayMeals } from "@/components/nutrition/TodayMeals";
import { WeightTrend } from "@/components/WeightTrend";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToday } from "@/hooks/useToday";
import { dayTitle } from "@/lib/dates";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { setAssignmentStatus } from "@/lib/assignments";
import { fetchQuestionnaires, questionnairesKey } from "@/lib/questionnaires";
import { athleteTeamKey, fetchAthleteTeam } from "@/pages/AthleteTeam";
import { Page } from "@/components/Page";

export function AthleteDashboard({ greetingName }: { greetingName: string }) {
  const { user } = useAuth();
  const today = useToday();
  const team = useQuery({
    queryKey: athleteTeamKey(user?.id),
    queryFn: () => fetchAthleteTeam(user!.id),
    enabled: !!user,
  });
  const questionnaires = useQuery({
    queryKey: questionnairesKey(user?.id),
    queryFn: () => fetchQuestionnaires(user!.id),
    enabled: !!user,
  });
  const queryClient = useQueryClient();
  const invites = team.data?.filter((a) => a.status === "pending" && a.initiated_by === "professional") ?? [];
  const accept = useMutation({
    mutationFn: (id: string) => setAssignmentStatus(id, "active"),
    onSuccess: () => toast({ title: "Condivisione attiva" }),
    onError: (e) => toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: athleteTeamKey(user?.id) }),
  });

  if (!user) return null;
  return (
    <Page>
      <PageHeader title={`Ciao, ${greetingName.split(" ")[0]}`} description={dayTitle(today)} />

      {invites.map((a) => (
        <Card key={a.id} className="p-4 mb-6 flex flex-wrap items-center gap-3 border-primary/40 bg-primary-soft">
          <Users className="h-5 w-5 text-primary" />
          <p className="text-sm flex-1 basis-52">
            <strong>{a.professional?.full_name || "Un professionista"}</strong> vuole seguirti come{" "}
            {a.assignment_type === "coaching" ? "coach" : "nutrizionista"}. Se accetti vedrà i dati che condividi.
          </p>
          <Button size="sm" disabled={accept.isPending} onClick={() => accept.mutate(a.id)}>Accetta</Button>
          <Button size="sm" variant="outline" asChild><Link to="/app/atleta/team">Cosa vedrà</Link></Button>
        </Card>
      ))}

      {questionnaires.data?.filter((x) => !x.submitted_at).map((x) => (
        <Card key={x.id} className="p-4 mb-6 flex flex-wrap items-center gap-3 border-primary/40 bg-primary-soft">
          <ClipboardList className="h-5 w-5 text-primary" />
          <p className="text-sm flex-1 basis-52">
            <strong>{x.professional?.full_name || (x.type === "coaching" ? "Il tuo coach" : "Il tuo nutrizionista")}</strong> ti chiede di compilare "{x.title}".
          </p>
          <Button size="sm" asChild><Link to={`/app/atleta/questionari/${x.id}`} aria-label={`Compila ${x.title}`}>Compila</Link></Button>
        </Card>
      ))}

      {team.data?.length === 0 && (
        <Card className="p-4 mb-6 flex flex-wrap items-center gap-3">
          <Search className="h-5 w-5 text-primary" />
          <p className="text-sm flex-1">Vuoi farti seguire? Scegli un coach o un nutrizionista dalla vetrina.</p>
          <Button size="sm" variant="outline" asChild><Link to="/app/atleta/esplora">Esplora la vetrina</Link></Button>
        </Card>
      )}

      <AccessNotice />
      <GettingStarted role="atleta" />
      <TodayCard athleteId={user.id} />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <div id="check-in" className="scroll-mt-20"><MorningCheckIn athleteId={user.id} /></div>
        <TodayMeals athleteId={user.id} />
        <WeightTrend athleteId={user.id} />
      </div>
    </Page>
  );
}
