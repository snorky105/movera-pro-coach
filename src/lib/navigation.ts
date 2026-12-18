import {
  LayoutDashboard,
  Users,
  Carrot,
  CookingPot,
  Copy,
  CreditCard,
  Dumbbell,
  History,
  Apple,
  LineChart,
  NotebookPen,
  CalendarDays,
  Search,
  Shield,
  Store,
  Timer,
  type LucideIcon,
} from "lucide-react";
import type { AreaRole } from "@/lib/roles";

type NavGroup = {
  label: string;
  items: { title: string; url: string; icon: LucideIcon }[];
};

/** Voci di menu per ruolo: usate dalla barra laterale e dalla ricerca. */
export const NAV: Record<AreaRole, NavGroup[]> = {
  coach: [
    {
      label: "Generale",
      items: [
        { title: "Dashboard", url: "/app/coach", icon: LayoutDashboard },
        { title: "Atleti", url: "/app/coach/atleti", icon: Users },
        { title: "Profilo Vetrina", url: "/app/coach/vetrina", icon: Store },
        { title: "Attività", url: "/app/coach/attivita", icon: History },
        { title: "Abbonamento", url: "/app/abbonamento", icon: CreditCard },
      ],
    },
    {
      label: "Coaching",
      items: [
        { title: "Schede allenamento", url: "/app/coach/schede", icon: Dumbbell },
        { title: "Modelli di scheda", url: "/app/coach/modelli", icon: Copy },
        { title: "Piani nutrizionali", url: "/app/coach/nutrizione", icon: Apple },
        { title: "Progressi e misure", url: "/app/coach/progressi", icon: LineChart },
        { title: "Calendario", url: "/app/coach/calendario", icon: CalendarDays },
      ],
    },
  ],
  nutrizionista: [
    {
      label: "Generale",
      items: [
        { title: "Dashboard", url: "/app/nutrizione", icon: LayoutDashboard },
        { title: "Atleti", url: "/app/nutrizione/atleti", icon: Users },
        { title: "Profilo Vetrina", url: "/app/nutrizione/vetrina", icon: Store },
        { title: "Attività", url: "/app/nutrizione/attivita", icon: History },
        { title: "Abbonamento", url: "/app/abbonamento", icon: CreditCard },
      ],
    },
    {
      label: "Nutrizione",
      items: [
        { title: "Piani nutrizionali", url: "/app/nutrizione/piani", icon: Apple },
        { title: "Modelli di piano", url: "/app/nutrizione/modelli", icon: Copy },
        { title: "Ricette", url: "/app/nutrizione/ricette", icon: CookingPot },
        { title: "I miei alimenti", url: "/app/nutrizione/alimenti", icon: Carrot },
        { title: "Progressi e misure", url: "/app/nutrizione/progressi", icon: LineChart },
        { title: "Calendario", url: "/app/nutrizione/calendario", icon: CalendarDays },
      ],
    },
  ],
  atleta: [
    {
      label: "Il mio percorso",
      items: [
        { title: "Dashboard", url: "/app/atleta", icon: LayoutDashboard },
        { title: "Le mie schede", url: "/app/atleta/schede", icon: Dumbbell },
        { title: "Il mio sport", url: "/app/atleta/sport", icon: Timer },
        { title: "Piano nutrizionale", url: "/app/atleta/nutrizione", icon: Apple },
        { title: "Diario alimentare", url: "/app/atleta/diario", icon: NotebookPen },
        { title: "Progressi e misure", url: "/app/atleta/progressi", icon: LineChart },
        { title: "Calendario", url: "/app/atleta/calendario", icon: CalendarDays },
        { title: "Trova professionista", url: "/app/atleta/esplora", icon: Search },
        { title: "Il mio Team & Inviti", url: "/app/atleta/team", icon: Users },
        { title: "Attività", url: "/app/atleta/attivita", icon: History },
      ],
    },
  ],
  admin: [
    {
      label: "Amministrazione",
      items: [{ title: "Pannello admin", url: "/app/admin", icon: Shield }],
    },
  ],
};
