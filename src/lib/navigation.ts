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
  ClipboardList,
  Palette,
  Search,
  Shield,
  Store,
  Timer,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { ROLE_HOME, type AreaRole } from "@/lib/roles";

type NavGroup = {
  label: string;
  items: { title: string; url: string; icon: LucideIcon }[];
};

/** Voci di menu per ruolo: usate dalla barra laterale e dalla ricerca. Prima il lavoro di ogni giorno. */
export const NAV: Record<AreaRole, NavGroup[]> = {
  coach: [
    {
      label: "Coaching",
      items: [
        { title: "Oggi", url: "/app/coach", icon: LayoutDashboard },
        { title: "Atleti", url: "/app/coach/atleti", icon: Users },
        { title: "Calendario", url: "/app/coach/calendario", icon: CalendarDays },
        { title: "Schede allenamento", url: "/app/coach/schede", icon: Dumbbell },
        { title: "Modelli di scheda", url: "/app/coach/modelli", icon: Copy },
        { title: "Questionari", url: "/app/coach/questionari", icon: ClipboardList },
        { title: "Piani nutrizionali", url: "/app/coach/nutrizione", icon: Apple },
        { title: "Progressi e misure", url: "/app/coach/progressi", icon: LineChart },
      ],
    },
    {
      label: "La tua attività",
      items: [
        { title: "Pagamenti", url: "/app/coach/pagamenti", icon: Wallet },
        { title: "Profilo Vetrina", url: "/app/coach/vetrina", icon: Store },
        { title: "Il tuo marchio", url: "/app/coach/marchio", icon: Palette },
        { title: "Registro attività", url: "/app/coach/attivita", icon: History },
        { title: "Abbonamento", url: "/app/abbonamento", icon: CreditCard },
      ],
    },
  ],
  nutrizionista: [
    {
      label: "Nutrizione",
      items: [
        { title: "Oggi", url: "/app/nutrizione", icon: LayoutDashboard },
        { title: "Atleti", url: "/app/nutrizione/atleti", icon: Users },
        { title: "Calendario", url: "/app/nutrizione/calendario", icon: CalendarDays },
        { title: "Piani nutrizionali", url: "/app/nutrizione/piani", icon: Apple },
        { title: "Modelli di piano", url: "/app/nutrizione/modelli", icon: Copy },
        { title: "Questionari", url: "/app/nutrizione/questionari", icon: ClipboardList },
        { title: "Ricette", url: "/app/nutrizione/ricette", icon: CookingPot },
        { title: "I miei alimenti", url: "/app/nutrizione/alimenti", icon: Carrot },
        { title: "Progressi e misure", url: "/app/nutrizione/progressi", icon: LineChart },
      ],
    },
    {
      label: "La tua attività",
      items: [
        { title: "Pagamenti", url: "/app/nutrizione/pagamenti", icon: Wallet },
        { title: "Profilo Vetrina", url: "/app/nutrizione/vetrina", icon: Store },
        { title: "Il tuo marchio", url: "/app/nutrizione/marchio", icon: Palette },
        { title: "Registro attività", url: "/app/nutrizione/attivita", icon: History },
        { title: "Abbonamento", url: "/app/abbonamento", icon: CreditCard },
      ],
    },
  ],
  atleta: [
    {
      label: "Il mio percorso",
      items: [
        { title: "Oggi", url: "/app/atleta", icon: LayoutDashboard },
        { title: "Le mie schede", url: "/app/atleta/schede", icon: Dumbbell },
        { title: "Piano nutrizionale", url: "/app/atleta/nutrizione", icon: Apple },
        { title: "Progressi e misure", url: "/app/atleta/progressi", icon: LineChart },
        { title: "Calendario", url: "/app/atleta/calendario", icon: CalendarDays },
        { title: "Diario alimentare", url: "/app/atleta/diario", icon: NotebookPen },
        { title: "Il mio sport", url: "/app/atleta/sport", icon: Timer },
      ],
    },
    {
      label: "Chi mi segue",
      items: [
        { title: "Il mio Team & Inviti", url: "/app/atleta/team", icon: Users },
        { title: "Questionari", url: "/app/atleta/questionari", icon: ClipboardList },
        { title: "Pagamenti", url: "/app/atleta/pagamenti", icon: Wallet },
        { title: "Trova professionista", url: "/app/atleta/esplora", icon: Search },
        { title: "Registro attività", url: "/app/atleta/attivita", icon: History },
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

type Tab = { label: string; url: string; icon: LucideIcon };

/** Le pagine nella barra in basso del telefono. L'admin ne ha una sola: niente barra. */
export const TABS: Partial<Record<AreaRole, Tab[]>> = {
  coach: [
    { label: "Oggi", url: "/app/coach", icon: LayoutDashboard },
    { label: "Atleti", url: "/app/coach/atleti", icon: Users },
    { label: "Schede", url: "/app/coach/schede", icon: Dumbbell },
    { label: "Agenda", url: "/app/coach/calendario", icon: CalendarDays },
  ],
  nutrizionista: [
    { label: "Oggi", url: "/app/nutrizione", icon: LayoutDashboard },
    { label: "Atleti", url: "/app/nutrizione/atleti", icon: Users },
    { label: "Piani", url: "/app/nutrizione/piani", icon: Apple },
    { label: "Agenda", url: "/app/nutrizione/calendario", icon: CalendarDays },
  ],
  atleta: [
    { label: "Oggi", url: "/app/atleta", icon: LayoutDashboard },
    { label: "Schede", url: "/app/atleta/schede", icon: Dumbbell },
    { label: "Dieta", url: "/app/atleta/nutrizione", icon: Apple },
    { label: "Progressi", url: "/app/atleta/progressi", icon: LineChart },
  ],
};

/** La home dell'area è prefisso di tutte le sue pagine: lì serve il confronto esatto. */
export const isActivePath = (role: AreaRole, url: string, pathname: string) =>
  url === ROLE_HOME[role] ? pathname === url : pathname === url || pathname.startsWith(`${url}/`);
