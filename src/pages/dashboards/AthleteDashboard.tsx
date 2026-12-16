import { useQuery } from "@tanstack/react-query";
import { Apple, Dumbbell, Search, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { Upcoming } from "@/components/agenda/Upcoming";
import { MorningCheckIn } from "@/components/MorningCheckIn";
import { PageHeader } from "@/components/PageHeader";
import { ProgressPhotos } from "@/components/ProgressPhotos";
import { WeightTrend } from "@/components/WeightTrend";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { athleteTeamKey, fetchAthleteTeam } from "@/pages/AthleteTeam";

export function AthleteDashboard({ greetingName }: { greetingName: string }) {
  const { user } = useAuth();
  const team = useQuery({
    queryKey: athleteTeamKey(user?.id),
    queryFn: () => fetchAthleteTeam(user!.id),
    enabled: !!user,
  });
  const invites =
    team.data?.filter((a) => a.status === "pending" && a.initiated_by === "professional").length ?? 0;

  if (!user) return null;
  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader
        eyebrow={`Ciao, ${greetingName}`}
        title="La tua giornata"
        description="Registra il check-in del mattino e segui i tuoi progressi."
      >
        <Button variant="outline" asChild>
          <Link to="/app/atleta/nutrizione" className="gap-2"><Apple className="h-4 w-4" /> Piano alimentare</Link>
        </Button>
        <Button asChild>
          <Link to="/app/atleta/schede" className="gap-2"><Dumbbell className="h-4 w-4" /> Le mie schede</Link>
        </Button>
      </PageHeader>

      {invites > 0 && (
        <Card className="p-4 mb-6 flex flex-wrap items-center gap-3 border-primary/40 bg-primary-soft/40">
          <Users className="h-5 w-5 text-primary" />
          <p className="text-sm flex-1">
            {invites === 1 ? "Hai un invito in attesa." : `Hai ${invites} inviti in attesa.`}
          </p>
          <Button size="sm" asChild><Link to="/app/atleta/team">Rispondi</Link></Button>
        </Card>
      )}

      {team.data?.length === 0 && (
        <Card className="p-4 mb-6 flex flex-wrap items-center gap-3 border-border/60">
          <Search className="h-5 w-5 text-primary" />
          <p className="text-sm flex-1">Vuoi farti seguire? Scegli un coach o un nutrizionista dalla vetrina.</p>
          <Button size="sm" variant="outline" asChild><Link to="/app/atleta/esplora">Esplora la vetrina</Link></Button>
        </Card>
      )}

      <Upcoming />
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
        <MorningCheckIn athleteId={user.id} />
        <WeightTrend athleteId={user.id} />
      </div>
      <ProgressPhotos athleteId={user.id} editable />
    </div>
  );
}
