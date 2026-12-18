import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { AnamnesisForm } from "@/components/AnamnesisForm";
import { AthleteMetrics } from "@/components/AthleteMetrics";
import { FoodDiary } from "@/components/FoodDiary";
import { MetricsPanel } from "@/components/MetricsPanel";
import { PageHeader } from "@/components/PageHeader";
import { PrivateNotes } from "@/components/PrivateNotes";
import { NutritionPlans } from "@/components/plans/NutritionPlans";
import { WorkoutPlans } from "@/components/plans/WorkoutPlans";
import { SportPanel } from "@/components/sport/SportPanel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { fetchAthletesWithoutConsent } from "@/lib/consent";
import { unwrap } from "@/lib/query";
import { ROLE_HOME } from "@/lib/roles";

/**
 * Scheda di un atleta collegato. Ognuno modifica solo il proprio dominio e vede
 * l'altro in sola lettura; lo stesso vincolo è imposto dalle policy RLS.
 */
export default function AthleteProfile() {
  const { athleteId = "" } = useParams();
  const { user, activeRole } = useAuth();
  const isCoach = activeRole === "coach";
  const type = isCoach ? "coaching" : "nutrition";

  const link = useQuery({
    queryKey: ["linked-athlete", user?.id, athleteId, type],
    queryFn: async () => {
      const row = unwrap(
        await supabase
          .from("athlete_assignments")
          .select("id, invited_email, athlete:profiles!athlete_assignments_athlete_id_fkey(full_name)")
          .eq("professional_id", user!.id)
          .eq("athlete_id", athleteId)
          .eq("assignment_type", type)
          .eq("status", "active")
          .maybeSingle(),
      );
      return row && { ...row, blocked: (await fetchAthletesWithoutConsent()).includes(athleteId) };
    },
    enabled: !!user,
  });

  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <Link
        to={`${ROLE_HOME[isCoach ? "coach" : "nutrizionista"]}/atleti`}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-5"
      >
        <ArrowLeft className="h-4 w-4" /> I tuoi atleti
      </Link>
      {link.error ? (
        <p className="text-sm text-destructive">Errore caricamento: {link.error.message}</p>
      ) : link.isPending ? (
        <Skeleton className="h-60" />
      ) : !link.data ? (
        <p className="py-16 text-center text-muted-foreground">
          Questo atleta non è collegato a te, oppure ha sospeso la condivisione.
        </p>
      ) : (
        <>
          <PageHeader
            title={link.data.athlete?.full_name || link.data.invited_email || "Atleta"}
            description={link.data.athlete?.full_name ? link.data.invited_email ?? undefined : undefined}
          >
            <Button variant="outline" asChild>
              <Link to={`${ROLE_HOME[isCoach ? "coach" : "nutrizionista"]}/calendario?atleta=${athleteId}`}>Calendario</Link>
            </Button>
          </PageHeader>
          {link.data.blocked ? (
            <p className="max-w-xl text-muted-foreground">
              Questo atleta non ha dato il consenso al trattamento dei dati sanitari, oppure lo ha revocato. Potrai vedere e
              modificare i suoi dati quando lo darà, accedendo a Movera.
            </p>
          ) : (
          <ProfileTabs key={`${athleteId}-${type}`} athleteId={athleteId} isCoach={isCoach} />
          )}
        </>
      )}
    </div>
  );
}

/** Il coach parte dalla panoramica: scheda attiva e metriche nella stessa schermata. */
function ProfileTabs({ athleteId, isCoach }: { athleteId: string; isCoach: boolean }) {
  const [tab, setTab] = useState(isCoach ? "panoramica" : "andamento");
  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList className="mb-6 h-auto flex-wrap">
        {isCoach && <TabsTrigger value="panoramica">Panoramica</TabsTrigger>}
        <TabsTrigger value="andamento">Andamento</TabsTrigger>
        <TabsTrigger value="allenamento">Allenamento{!isCoach && " (sola lettura)"}</TabsTrigger>
        <TabsTrigger value="sport">Sport{!isCoach && " (sola lettura)"}</TabsTrigger>
        <TabsTrigger value="nutrizione">Nutrizione{isCoach && " (sola lettura)"}</TabsTrigger>
        <TabsTrigger value="diario">Diario alimentare</TabsTrigger>
        {!isCoach && <TabsTrigger value="anamnesi">Anamnesi</TabsTrigger>}
        <TabsTrigger value="note">Note private</TabsTrigger>
      </TabsList>
      {isCoach && (
        <TabsContent value="panoramica">
          <div className="grid gap-6 items-start xl:grid-cols-[minmax(0,1fr)_340px]">
            <AthleteMetrics athleteId={athleteId} onDetails={() => setTab("andamento")} />
            <section aria-label="Scheda attiva" className="min-w-0 xl:order-first">
              <WorkoutPlans athleteId={athleteId} editable activeOnly />
            </section>
          </div>
        </TabsContent>
      )}
      <TabsContent value="andamento"><MetricsPanel athleteId={athleteId} /></TabsContent>
      <TabsContent value="allenamento"><WorkoutPlans athleteId={athleteId} editable={isCoach} /></TabsContent>
      <TabsContent value="sport"><SportPanel athleteId={athleteId} canTest={isCoach} /></TabsContent>
      <TabsContent value="nutrizione"><NutritionPlans athleteId={athleteId} editable={!isCoach} /></TabsContent>
      <TabsContent value="diario"><FoodDiary athleteId={athleteId} /></TabsContent>
      {!isCoach && <TabsContent value="anamnesi"><AnamnesisForm athleteId={athleteId} /></TabsContent>}
      <TabsContent value="note"><PrivateNotes athleteId={athleteId} type={isCoach ? "coaching" : "nutrition"} /></TabsContent>
    </Tabs>
  );
}
