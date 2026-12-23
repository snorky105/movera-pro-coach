import { useQueryClient } from "@tanstack/react-query";
import { InviteAthleteDialog } from "@/components/InviteAthleteDialog";
import { PageHeader } from "@/components/PageHeader";
import { TeamRoster } from "@/components/TeamRoster";
import { useAuth } from "@/hooks/useAuth";
import { ROLE_HOME } from "@/lib/roles";
import { Page } from "@/components/Page";

export default function Atleti() {
  const { activeRole } = useAuth();
  const queryClient = useQueryClient();
  const isNutritionist = activeRole === "nutrizionista";
  const type = isNutritionist ? "nutrition" : "coaching";

  return (
    <Page>
      <PageHeader title="I tuoi atleti">
        <InviteAthleteDialog type={type} onInvited={() => queryClient.invalidateQueries({ queryKey: ["team"] })} />
      </PageHeader>
      <TeamRoster
        type={type}
        basePath={ROLE_HOME[isNutritionist ? "nutrizionista" : "coach"]}
      />
    </Page>
  );
}
