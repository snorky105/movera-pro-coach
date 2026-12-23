import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Lock } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { AnamnesisForm } from "@/components/AnamnesisForm";
import { AthleteMetrics } from "@/components/AthleteMetrics";
import { FoodDiary } from "@/components/FoodDiary";
import { MetricsPanel } from "@/components/MetricsPanel";
import { PageHeader } from "@/components/PageHeader";
import { PrivateNotes } from "@/components/PrivateNotes";
import { NutritionPlans } from "@/components/plans/NutritionPlans";
import { CyclePanel } from "@/components/cycles/CyclePanel";
import { WorkoutPlans } from "@/components/plans/WorkoutPlans";
import { QuestionnairePanel } from "@/components/questionnaires/QuestionnairePanel";
import { SportPanel } from "@/components/sport/SportPanel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollTabsList, ScrollTabsTrigger, Tabs, TabsContent } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { fetchAthletesWithoutConsent } from "@/lib/consent";
import { unwrap } from "@/lib/query";
import { ROLE_HOME } from "@/lib/roles";
import { Page } from "@/components/Page";
import { LoadError } from "@/components/LoadError";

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
    <Page>
      <Link
        to={`${ROLE_HOME[isCoach ? "coach" : "nutrizionista"]}/atleti`}
        className="inline-flex items-center mb-2 min-h-9 gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> I tuoi atleti
      </Link>
      {link.error ? (
        <LoadError error={link.error} />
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
              <Link to={`${ROLE_HOME[isCoach ? "coach" : "nutrizionista"]}/calendario?atleta=${athleteId}`}><CalendarDays /> Calendario</Link>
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
    </Page>
  );
}

/** Si vede ma non si modifica: è il lavoro dell'altro professionista. */
const ReadOnly = () => (
  <>
    <span className="sr-only"> (sola lettura)</span>
    <Lock aria-hidden className="ml-1.5 h-3 w-3" />
  </>
);

/** Il coach parte dalla panoramica: scheda attiva e metriche nella stessa schermata. */
function ProfileTabs({ athleteId, isCoach }: { athleteId: string; isCoach: boolean }) {
  const [params, setParams] = useSearchParams();
  const first = isCoach ? "panoramica" : "andamento";
  const tabs = ["panoramica", "andamento", "allenamento", "programma", "sport", "nutrizione", "diario", "questionari", "anamnesi", "note"]
    .filter((t) => t !== (isCoach ? "anamnesi" : "panoramica"));
  const wanted = params.get("scheda") ?? first;
  const tab = tabs.includes(wanted) ? wanted : first;
  // Nell'indirizzo: ricaricando o tornando indietro si ritrova la stessa scheda.
  const setTab = (next: string) =>
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      if (next === first) p.delete("scheda");
      else p.set("scheda", next);
      return p;
    }, { replace: true });
  return (
    <Tabs value={tab} onValueChange={setTab}>
      <ScrollTabsList aria-label="Dati dell'atleta">
        {isCoach && <ScrollTabsTrigger value="panoramica">Panoramica</ScrollTabsTrigger>}
        <ScrollTabsTrigger value="andamento">Andamento</ScrollTabsTrigger>
        <ScrollTabsTrigger value="allenamento">Allenamento{!isCoach && <ReadOnly />}</ScrollTabsTrigger>
        <ScrollTabsTrigger value="programma">Programma{!isCoach && <ReadOnly />}</ScrollTabsTrigger>
        <ScrollTabsTrigger value="sport">Sport{!isCoach && <ReadOnly />}</ScrollTabsTrigger>
        <ScrollTabsTrigger value="nutrizione">Nutrizione{isCoach && <ReadOnly />}</ScrollTabsTrigger>
        <ScrollTabsTrigger value="diario">Diario alimentare</ScrollTabsTrigger>
        <ScrollTabsTrigger value="questionari">Questionari</ScrollTabsTrigger>
        {!isCoach && <ScrollTabsTrigger value="anamnesi">Anamnesi</ScrollTabsTrigger>}
        <ScrollTabsTrigger value="note">Note private</ScrollTabsTrigger>
      </ScrollTabsList>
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
      <TabsContent value="programma"><CyclePanel athleteId={athleteId} editable={isCoach} /></TabsContent>
      <TabsContent value="sport"><SportPanel athleteId={athleteId} canTest={isCoach} /></TabsContent>
      <TabsContent value="nutrizione"><NutritionPlans athleteId={athleteId} editable={!isCoach} /></TabsContent>
      <TabsContent value="diario"><FoodDiary athleteId={athleteId} /></TabsContent>
      <TabsContent value="questionari"><QuestionnairePanel athleteId={athleteId} home={ROLE_HOME[isCoach ? "coach" : "nutrizionista"]} /></TabsContent>
      {!isCoach && <TabsContent value="anamnesi"><AnamnesisForm athleteId={athleteId} /></TabsContent>}
      <TabsContent value="note"><PrivateNotes athleteId={athleteId} type={isCoach ? "coaching" : "nutrition"} /></TabsContent>
    </Tabs>
  );
}
