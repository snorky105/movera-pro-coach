import { useQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import type { AssignmentType } from "@/lib/assignments";
import { fetchBlocks, paymentsKey } from "@/lib/payments";

/** Per l'atleta: perché non vede più la scheda o il piano, e cosa può fare. */
export function AccessNotice({ type }: { type?: AssignmentType }) {
  const { user } = useAuth();
  const { data } = useQuery({ queryKey: paymentsKey(user?.id, "blocks"), queryFn: fetchBlocks, enabled: !!user });
  if (!Array.isArray(data)) return null;
  return data.filter((b) => !type || b.type === type).map((b) => (
    <Card key={b.professional_id + b.type} role="status" className="mb-6 flex flex-wrap items-center gap-3 border-destructive/40 p-4">
      <Lock className="h-5 w-5 text-destructive" />
      <p className="flex-1 basis-52 text-sm">
        <strong>{b.name || (b.type === "coaching" ? "Il tuo coach" : "Il tuo nutrizionista")}</strong> ha sospeso{" "}
        {b.type === "coaching" ? "le tue schede" : "il tuo piano alimentare"}. Misure, diario e allenamenti registrati restano tuoi.
      </p>
      <Button size="sm" asChild><Link to="/app/atleta/pagamenti">Vai ai pagamenti</Link></Button>
    </Card>
  ));
}
