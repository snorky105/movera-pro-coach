import { PageHeader } from "@/components/PageHeader";
import { TeamRoster } from "@/components/TeamRoster";
import { useAuth } from "@/hooks/useAuth";
import { ROLE_HOME } from "@/lib/roles";

export default function Atleti() {
  const { activeRole } = useAuth();
  const isNutritionist = activeRole === "nutrizionista";

  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader
        title="I tuoi atleti"
        description="Invita gli atleti, segui i loro dati condivisi e apri la scheda di ognuno."
      />
      <TeamRoster
        type={isNutritionist ? "nutrition" : "coaching"}
        basePath={ROLE_HOME[isNutritionist ? "nutrizionista" : "coach"]}
      />
    </div>
  );
}
