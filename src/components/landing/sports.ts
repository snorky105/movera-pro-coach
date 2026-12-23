type Kind = "strength" | "endurance" | "technique" | "meeting";
type Session = { kind: Kind; label: string; min: number };
const strength = (label: string, min: number): Session => ({ kind: "strength", label, min });
const endurance = (label: string, min: number): Session => ({ kind: "endurance", label, min });
const technique = (label: string, min: number): Session => ({ kind: "technique", label, min });
const meeting = (label: string, min: number): Session => ({ kind: "meeting", label, min });

export type SportExample = {
  id: "bodybuilding" | "hyrox" | "running" | "swimming" | "football" | "tennis";
  name: string;
  /** Da lunedì a domenica, `null` = riposo. */
  days: (Session | null)[];
};

/** Settimane inventate. */
export const SPORTS: SportExample[] = [
  {
    id: "bodybuilding",
    name: "Bodybuilding",
    days: [
      strength("Petto e tricipiti", 75), strength("Schiena e bicipiti", 80), null, strength("Gambe", 90),
      strength("Spalle e braccia", 70), endurance("Cardio leggero", 30), meeting("Check con il coach", 30),
    ],
  },
  {
    id: "hyrox",
    name: "Hyrox",
    days: [
      endurance("Corsa a ritmo, 8 km", 42), strength("Slitta e affondi", 60), endurance("SkiErg e vogatore", 45), null,
      strength("Wall ball e farmer carry", 50), endurance("Simulazione, 4 stazioni", 75), null,
    ],
  },
  {
    id: "running",
    name: "Running",
    days: [
      endurance("Corsa facile, 8 km", 46), strength("Forza gambe", 40), null, endurance("Ripetute 6 x 800 m", 55),
      null, endurance("Lungo, 14 km", 80), meeting("Check con il coach", 30),
    ],
  },
  {
    id: "swimming",
    name: "Nuoto",
    days: [
      technique("Tecnica stile libero", 50), strength("Forza a secco", 40), endurance("Serie 6 x 100 m", 60), null,
      endurance("Resistenza, 3 km", 65), meeting("Visita nutrizionista", 45), null,
    ],
  },
  {
    id: "football",
    name: "Calcio",
    days: [
      null, strength("Forza gambe", 50), endurance("Resistenza, 4 x 4 minuti", 45), technique("Tecnica con palla", 70),
      endurance("Scatti e mobilità", 35), null, technique("Partita", 90),
    ],
  },
  {
    id: "tennis",
    name: "Tennis",
    days: [
      technique("Servizio e risposta", 70), strength("Forza generale", 50), null, technique("Scambi da fondo", 80),
      endurance("Scatti laterali", 35), technique("Partita di allenamento", 90), null,
    ],
  },
];

/** Come nel catalogo public.sports. */
export const ALL_SPORTS = [
  "Bodybuilding", "Powerlifting", "Pesistica olimpica", "CrossFit", "Hyrox", "Calisthenics", "Allenamento funzionale",
  "Running", "Trail running", "Atletica leggera", "Ciclismo", "Nuoto", "Triathlon", "Calcio", "Basket", "Pallavolo",
  "Rugby", "Tennis", "Padel", "Sport da combattimento", "Ginnastica", "Arrampicata", "Sci", "Yoga e Pilates",
];
