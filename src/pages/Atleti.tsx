import { LegacyRoster } from "@/components/LegacyRoster";
import { PageHeader } from "@/components/PageHeader";
import { TeamRoster } from "@/components/TeamRoster";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/useAuth";
import { useLegacyRoster } from "@/hooks/useLegacyRoster";
import { ROLE_HOME } from "@/lib/roles";

export default function Atleti() {
  const { activeRole } = useAuth();
  const isNutritionist = activeRole === "nutrizionista";
  const type = isNutritionist ? "nutrition" : "coaching";
  const legacy = useLegacyRoster();
  const oldAthletes = legacy.data ?? [];
  const team = <TeamRoster type={type} basePath={ROLE_HOME[isNutritionist ? "nutrizionista" : "coach"]} />;

  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader
        eyebrow="Atleti"
        title="I tuoi atleti"
        description="Invita gli atleti, segui i loro dati condivisi e apri la scheda di ognuno."
      />
      {legacy.error && (
        <p className="mb-6 text-sm text-destructive">Vecchio elenco non disponibile: {legacy.error.message}</p>
      )}
      <Tabs defaultValue="team">
        {/* Chi non ha mai usato l'elenco manuale non lo vede. */}
        {oldAthletes.length > 0 && (
          <TabsList className="mb-6">
            <TabsTrigger value="team">Atleti collegati</TabsTrigger>
            <TabsTrigger value="vecchio">Vecchio elenco ({oldAthletes.length})</TabsTrigger>
          </TabsList>
        )}
        <TabsContent value="team" className="mt-0">{team}</TabsContent>
        <TabsContent value="vecchio" className="mt-0">
          {oldAthletes.length > 0 ? (
            <LegacyRoster athletes={oldAthletes} type={type} />
          ) : (
            <p className="text-sm text-muted-foreground">Il vecchio elenco è vuoto: da ora trovi tutti gli atleti tra quelli collegati.</p>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
