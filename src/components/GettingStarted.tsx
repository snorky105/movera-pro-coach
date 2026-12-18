import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Circle } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/query";
import type { AreaRole } from "@/lib/roles";

type GuidedRole = Exclude<AreaRole, "admin">;
type Step = { title: string; hint: string; to: string; action: string; done: (userId: string) => Promise<boolean> };

const some = async (query: PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>) =>
  (unwrap(await query) as unknown[]).length > 0;

const invited = (type: "coaching" | "nutrition") => async (id: string) =>
  (await some(supabase.from("athlete_assignments").select("id").eq("professional_id", id).eq("assignment_type", type).limit(1))) ||
  (await some(supabase.from("assignment_invitations").select("id").eq("professional_id", id).eq("assignment_type", type).limit(1)));

const STEPS: Record<GuidedRole, Step[]> = {
  coach: [
    {
      title: "Prepara la tua prima scheda come modello",
      hint: "Puoi farlo subito, anche senza atleti: la assegnerai con un click.",
      to: "/app/coach/modelli",
      action: "Crea un modello",
      done: (id) => some(supabase.from("workout_templates").select("id").eq("created_by", id).limit(1)),
    },
    {
      title: "Invita un atleta",
      hint: "Basta la sua email. Vedrai i suoi dati dopo che avrà accettato.",
      to: "/app/coach/atleti",
      action: "Invita",
      done: invited("coaching"),
    },
    {
      title: "Assegna una scheda",
      hint: "Quando l'atleta ha accettato, parti dal modello che hai preparato.",
      to: "/app/coach/schede",
      action: "Vai alle schede",
      done: (id) => some(supabase.from("workout_plans").select("id").eq("created_by", id).neq("athlete_id", id).limit(1)),
    },
  ],
  nutrizionista: [
    {
      title: "Invita un atleta",
      hint: "Basta la sua email. Vedrai i suoi dati dopo che avrà accettato.",
      to: "/app/nutrizione/atleti",
      action: "Invita",
      done: invited("nutrition"),
    },
    {
      title: "Prepara il primo piano alimentare",
      hint: "Si può creare quando l'atleta ha accettato l'invito.",
      to: "/app/nutrizione/piani",
      action: "Vai ai piani",
      done: (id) => some(supabase.from("nutrition_plans").select("id").eq("created_by", id).neq("athlete_id", id).limit(1)),
    },
  ],
  atleta: [
    {
      title: "Fai il primo check-in",
      hint: "Peso, sonno ed energia: lo trovi qui sotto e compili solo quello che vuoi.",
      to: "#check-in",
      action: "Compila",
      done: (id) => some(supabase.from("check_ins").select("id").eq("athlete_id", id).limit(1)),
    },
    {
      title: "Avvia una scheda di allenamento",
      hint: "Te la prepara il tuo coach oppure, se ti alleni da solo, la crei tu.",
      to: "/app/atleta/schede",
      action: "Vai alle schede",
      done: (id) => some(supabase.from("workout_plans").select("id").eq("athlete_id", id).limit(1)),
    },
    {
      title: "Registra il primo allenamento",
      hint: "Segna le serie mentre ti alleni: i progressi si aggiornano da soli.",
      to: "/app/atleta/schede",
      action: "Registra",
      done: (id) => some(supabase.from("workout_set_logs").select("id").eq("athlete_id", id).limit(1)),
    },
  ],
};

const readHidden = (key: string) => {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false; // storage bloccato dal browser
  }
};

/** Primi passi: l'avanzamento viene dai dati reali. Sparisce da sola quando è completa. */
export function GettingStarted({ role }: { role: GuidedRole }) {
  const { user } = useAuth();
  const key = `movera:inizio:${user?.id}:${role}`;
  const [closed, setClosed] = useState(false);
  const hidden = closed || readHidden(key);
  const steps = STEPS[role];
  const { data: done } = useQuery({
    queryKey: ["getting-started", user?.id, role],
    queryFn: () => Promise.all(steps.map((s) => s.done(user!.id))),
    enabled: !!user && !hidden,
    refetchOnMount: "always",
  });

  // È un aiuto: in caso di errore non si mostra nulla e la dashboard resta utilizzabile.
  if (hidden || !done || done.every(Boolean)) return null;
  const count = done.filter(Boolean).length;
  const next = done.indexOf(false);
  const hide = () => {
    setClosed(true);
    try {
      localStorage.setItem(key, "1");
    } catch {
      // storage bloccato: resta nascosta fino alla prossima visita
    }
  };

  return (
    <Card role="region" aria-label="Inizia in 5 minuti" className="mb-8 border-border/60 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div>
          <h2 className="font-display text-xl font-bold">Inizia in 5 minuti</h2>
          <p className="text-sm text-muted-foreground">{count} di {steps.length} passi completati</p>
        </div>
        <Button variant="ghost" size="sm" onClick={hide}>Nascondi</Button>
      </div>
      <ol className="divide-y divide-border/60 border-t border-border/60">
        {steps.map((s, i) => (
          <li key={s.title} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
            {done[i] ? (
              <Check className="h-5 w-5 shrink-0 text-success" aria-label="Fatto" />
            ) : (
              <Circle className="h-5 w-5 shrink-0 text-muted-foreground" aria-label="Da fare" />
            )}
            <div className="min-w-0 flex-1 basis-52">
              <p className={done[i] ? "text-sm text-muted-foreground" : "text-sm font-medium"}>{s.title}</p>
              {!done[i] && <p className="text-sm text-muted-foreground">{s.hint}</p>}
            </div>
            {!done[i] && (
              <Button size="sm" variant={i === next ? "default" : "outline"} asChild>
                {s.to.startsWith("#") ? <a href={s.to}>{s.action}</a> : <Link to={s.to}>{s.action}</Link>}
              </Button>
            )}
          </li>
        ))}
      </ol>
    </Card>
  );
}
