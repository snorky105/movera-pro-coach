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
  log: { title: string; detail: string; unit: string; planned: string; done: string[] };
};

/** Settimane e sedute inventate, ma con le misure che l'app registra davvero. */
export const SPORTS: SportExample[] = [
  {
    id: "bodybuilding",
    name: "Bodybuilding",
    days: [
      strength("Petto e tricipiti", 75), strength("Schiena e bicipiti", 80), null, strength("Gambe", 90),
      strength("Spalle e braccia", 70), endurance("Cardio leggero", 30), meeting("Check con il coach", 30),
    ],
    log: { title: "Panca piana, 4 x 8", detail: "80 kg, recupero 2 minuti.", unit: "Serie", planned: "8 x 80 kg", done: ["8 x 80 kg", "8 x 80 kg", "8 x 80 kg", "7 x 80 kg"] },
  },
  {
    id: "hyrox",
    name: "Hyrox",
    days: [
      endurance("Corsa a ritmo, 8 km", 42), strength("Slitta e affondi", 60), endurance("SkiErg e vogatore", 45), null,
      strength("Wall ball e farmer carry", 50), endurance("Simulazione, 4 stazioni", 75), null,
    ],
    log: { title: "Slitta in spinta, 4 x 25 m", detail: "102 kg, recupero 90 secondi.", unit: "Serie", planned: "0:30", done: ["0:28", "0:29", "0:31", "0:33"] },
  },
  {
    id: "running",
    name: "Running",
    days: [
      endurance("Corsa facile, 8 km", 46), strength("Forza gambe", 40), null, endurance("Ripetute 6 x 800 m", 55),
      null, endurance("Lungo, 14 km", 80), meeting("Check con il coach", 30),
    ],
    log: { title: "Ripetute, 6 x 800 m", detail: "Ritmo 3:45/km, recupero 90 secondi.", unit: "Ripetuta", planned: "3:00", done: ["2:59", "3:00", "3:01", "2:58", "3:02", "2:57"] },
  },
  {
    id: "swimming",
    name: "Nuoto",
    days: [
      technique("Tecnica stile libero", 50), strength("Forza a secco", 40), endurance("Serie 6 x 100 m", 60), null,
      endurance("Resistenza, 3 km", 65), meeting("Visita nutrizionista", 45), null,
    ],
    log: { title: "Stile libero, 6 x 100 m", detail: "Ritmo 1:45/100 m, recupero 20 secondi.", unit: "Ripetuta", planned: "1:45", done: ["1:43", "1:44", "1:45", "1:45", "1:47", "1:46"] },
  },
  {
    id: "football",
    name: "Calcio",
    days: [
      null, strength("Forza gambe", 50), endurance("Resistenza, 4 x 4 minuti", 45), technique("Tecnica con palla", 70),
      endurance("Scatti e mobilità", 35), null, technique("Partita", 90),
    ],
    log: { title: "Scatti, 5 x 150 m", detail: "Recupero 2 minuti.", unit: "Ripetuta", planned: "0:26", done: ["0:25", "0:25", "0:26", "0:26", "0:27"] },
  },
  {
    id: "tennis",
    name: "Tennis",
    days: [
      technique("Servizio e risposta", 70), strength("Forza generale", 50), null, technique("Scambi da fondo", 80),
      endurance("Scatti laterali", 35), technique("Partita di allenamento", 90), null,
    ],
    log: { title: "Scatti laterali, 5 x 40 m", detail: "Recupero 45 secondi.", unit: "Ripetuta", planned: "0:12", done: ["0:12", "0:11", "0:12", "0:12", "0:13"] },
  },
];

/** Come nel catalogo public.sports. */
export const ALL_SPORTS = [
  "Bodybuilding", "Powerlifting", "Pesistica olimpica", "CrossFit", "Hyrox", "Calisthenics", "Allenamento funzionale",
  "Running", "Trail running", "Atletica leggera", "Ciclismo", "Nuoto", "Triathlon", "Calcio", "Basket", "Pallavolo",
  "Rugby", "Tennis", "Padel", "Sport da combattimento", "Ginnastica", "Arrampicata", "Sci", "Yoga e Pilates",
];
