import type { LibraryExercise } from "@/lib/exercises";
import type { Interval } from "@/lib/interval";
import type { TestId } from "@/lib/sportTests";
import type { ToolId } from "@/lib/zones";
import type { ExerciseKind } from "@/lib/effort";
import type { SetsForm } from "@/lib/workoutForm";

/** Valori già compilati quando si aggiunge l'esercizio alla scheda. */
export type Preset = { kind: ExerciseKind; sets: Partial<Pick<SetsForm, "sets" | "reps" | "distance" | "duration" | "rest">> };
type Drill = [name: string, preset: Preset];

export type SportConfig = {
  tests: TestId[];
  tools: ToolId[];
  timers: Interval[];
  drills: Drill[];
};

const interval = (label: string, work: number, rest: number, rounds: number): Interval => ({ label, work, rest, rounds });
const TABATA = interval("Tabata 8 x 20/10", 20, 10, 8);

const pause = (seconds: number) => (seconds ? `${seconds}s` : "");
const lift = (name: string, sets: number, reps: string, rest: number): Drill => [name, { kind: "load", sets: { sets: String(sets), reps, rest: pause(rest) } }];
const timed = (name: string, sets: number, duration: string, rest: number): Drill => [name, { kind: "time", sets: { sets: String(sets), duration, rest: pause(rest) } }];
const meters = (name: string, sets: number, distance: string, rest: number): Drill => [name, { kind: "time", sets: { sets: String(sets), distance, rest: pause(rest) } }];
/** `effort` è una distanza ("400 m") o una durata ("20:00"). */
const endurance = (name: string, sets: number, effort: string, rest = 0): Drill =>
  [name, { kind: "time", sets: { sets: String(sets), [effort.includes(":") ? "duration" : "distance"]: effort, rest: pause(rest) } }];

const GENERIC: SportConfig = { tests: ["hr-max", "hr-rest", "cooper", "push-ups", "plank"], tools: ["hr", "vo2"], timers: [TABATA], drills: [] };

const CONFIG: Record<string, SportConfig> = {
  bodybuilding: {
    tests: ["squat-1rm", "bench-1rm", "deadlift-1rm", "press-1rm", "pull-ups"],
    tools: ["percent"],
    timers: [interval("Super serie 45/15", 45, 15, 10), TABATA],
    drills: [
      lift("Panca inclinata manubri in rest-pause", 3, "8+4+4", 120), lift("Alzate laterali in stripping", 3, "12+10+8", 90),
      lift("Leg extension in stripping", 3, "12+10+8", 90), lift("Pullover al cavo", 3, "12-15", 60),
      lift("Hack squat", 4, "8-12", 120), lift("Curl ai cavi a 21", 3, "21", 75),
    ],
  },
  powerlifting: {
    tests: ["squat-1rm", "bench-1rm", "deadlift-1rm"],
    tools: ["powerlifting", "percent"],
    timers: [interval("Singole ogni 2 minuti", 120, 0, 10)],
    drills: [
      lift("Squat con fermo", 4, "3", 180), lift("Box squat", 5, "3", 180), lift("Panca con fermo", 5, "3", 180), lift("Board press", 4, "4", 180),
      lift("Stacco dai blocchi", 4, "3", 210), lift("Stacco con deficit", 4, "4", 180), lift("Good morning", 3, "8", 120),
    ],
  },
  weightlifting: {
    tests: ["snatch-1rm", "clean-jerk-1rm", "clean-1rm", "front-squat-1rm", "squat-1rm"],
    tools: ["weightlifting", "percent"],
    timers: [interval("Ogni minuto, 10 minuti", 60, 0, 10), interval("Ogni 90 secondi x 8", 90, 0, 8)],
    drills: [
      lift("Strappo", 5, "2", 150), lift("Slancio", 5, "1+1", 180), lift("Strappo in sospensione", 4, "3", 120),
      lift("Girata in sospensione", 4, "3", 120), lift("Tirata di strappo", 4, "3", 120), lift("Tirata di girata", 4, "3", 120),
      lift("Overhead squat", 4, "3", 150), lift("Front squat", 4, "3", 180), lift("Push press", 4, "4", 120),
    ],
  },
  crossfit: {
    tests: ["fran", "grace", "cindy", "murph", "row-2000", "squat-1rm", "deadlift-1rm", "snatch-1rm", "clean-jerk-1rm", "pull-ups"],
    tools: ["percent"],
    timers: [interval("EMOM 10", 60, 0, 10), interval("EMOM 20", 60, 0, 20), interval("AMRAP 12", 720, 0, 1), interval("AMRAP 20", 1200, 0, 1), TABATA],
    drills: [
      lift("Thruster", 5, "9", 90), lift("Wall ball", 4, "20", 60), lift("Trazioni kipping", 4, "10", 90), lift("Toes to bar", 4, "10", 60),
      lift("Kettlebell swing", 4, "20", 60), lift("Box jump", 4, "12", 60), lift("Burpee over the bar", 3, "15", 90),
      timed("Double under", 5, "0:45", 45), meters("Vogatore", 5, "500 m", 90), timed("AMRAP", 1, "12:00", 0),
    ],
  },
  hyrox: {
    tests: ["hyrox-race", "run-5k", "run-10k", "ski-1000", "row-1000", "hr-max", "hr-rest"],
    tools: ["run", "race", "hr"],
    timers: [interval("Stazioni 8 x 4:00/1:00", 240, 60, 8), interval("EMOM 20", 60, 0, 20)],
    drills: [
      endurance("Corsa tra le stazioni", 8, "1 km", 60), meters("SkiErg", 4, "1000 m", 90), meters("Spinta della slitta", 4, "50 m", 90),
      meters("Trazione della slitta", 4, "50 m", 90), meters("Burpee broad jump", 3, "80 m", 120), meters("Vogatore", 4, "1000 m", 90),
      meters("Farmer's carry", 4, "200 m", 90), meters("Affondi con sacco", 3, "100 m", 120), lift("Wall ball", 4, "25", 60),
    ],
  },
  calisthenics: {
    tests: ["pull-ups", "push-ups", "dips", "muscle-ups", "pull-up-added-1rm", "dip-added-1rm", "front-lever", "handstand-hold", "l-sit"],
    tools: ["added"],
    timers: [interval("Skill: 10 x 15/45", 15, 45, 10), interval("Ogni 2 minuti x 8", 120, 0, 8)],
    drills: [
      lift("Trazioni zavorrate", 5, "5", 180), lift("Dip zavorrati", 5, "5", 180), lift("Muscle up", 5, "3", 150), lift("Pseudo planche push up", 4, "8", 120),
      lift("Piegamenti in verticale", 4, "6", 120), timed("Front lever tuck", 5, "0:15", 120), timed("Planche tuck", 5, "0:15", 120),
      timed("Verticale al muro", 4, "0:45", 90), timed("L-sit", 5, "0:20", 60),
    ],
  },
  functional: {
    tests: ["push-ups", "pull-ups", "plank", "squat-1rm", "cooper", "row-1000", "hr-max", "hr-rest"],
    tools: ["hr", "vo2", "percent"],
    timers: [interval("Circuito 40/20 x 12", 40, 20, 12), interval("Circuito 30/30 x 10", 30, 30, 10), TABATA],
    drills: [
      lift("Kettlebell swing", 4, "15", 60), lift("Goblet squat", 4, "12", 60), timed("Battle rope", 5, "0:30", 30), timed("Mountain climber", 4, "0:30", 30),
      meters("Farmer's carry", 4, "40 m", 60), lift("Rematore al TRX", 4, "12", 60), timed("Turkish get up", 3, "1:00", 60), lift("Step up", 3, "10", 60),
    ],
  },
  running: {
    tests: ["run-5k", "run-10k", "run-21k", "run-42k", "run-1500", "cooper", "hr-max", "hr-rest"],
    tools: ["run", "race", "hr", "vo2"],
    timers: [interval("30/30 x 12", 30, 30, 12), interval("1:00/1:00 x 10", 60, 60, 10), interval("3:00/2:00 x 5", 180, 120, 5)],
    drills: [
      endurance("Corsa lenta", 1, "10 km"), endurance("Lungo", 1, "18 km"), endurance("Corsa media", 1, "8 km"), endurance("Ritmo soglia", 3, "10:00", 120),
      endurance("Ripetute 400 m", 10, "400 m", 75), endurance("Ripetute 1000 m", 6, "1 km", 120), endurance("Allunghi", 6, "100 m", 60), endurance("Salite brevi", 8, "0:15", 90),
      timed("Skip e andature", 4, "0:30", 30), lift("Calf su una gamba", 3, "12", 60),
    ],
  },
  "trail-running": {
    tests: ["climb-rate", "trail-longest", "run-10k", "run-21k", "wall-sit", "hr-max", "hr-rest"],
    tools: ["climb", "run", "hr"],
    timers: [interval("Salite 2:00/2:00 x 8", 120, 120, 8), interval("30/30 x 12", 30, 30, 12)],
    drills: [
      endurance("Uscita lunga su sentiero", 1, "20 km"), endurance("Ripetute in salita", 6, "3:00", 180), endurance("Discesa tecnica", 5, "2:00", 120),
      timed("Camminata veloce in salita", 3, "10:00", 180), timed("Sedia al muro", 4, "1:00", 60), lift("Step up con zaino", 4, "12", 90),
      lift("Squat eccentrico lento", 4, "8", 120), lift("Calf su gradino", 4, "15", 60),
    ],
  },
  athletics: {
    tests: ["run-100", "run-200", "run-400", "run-800", "run-1500", "long-jump", "high-jump", "shot-put", "sprint-30", "cmj", "squat-1rm"],
    tools: ["jump", "percent", "race"],
    timers: [interval("Tecnica 8 x 30/90", 30, 90, 8)],
    drills: [
      endurance("Sprint dai blocchi", 6, "30 m", 180), endurance("Sprint lanciato", 4, "30 m", 240), endurance("Resistenza alla velocità", 4, "150 m", 360),
      endurance("Ripetute 200 m", 6, "200 m", 180), timed("Skip e andature", 4, "0:20", 60), lift("Balzi alternati", 4, "10", 120),
      lift("Salto su box", 4, "5", 120), lift("Girata al petto", 4, "3", 150), lift("Lanci dorsali con palla medica", 4, "6", 90),
    ],
  },
  cycling: {
    tests: ["ftp", "power-5min", "power-5s", "hr-max", "hr-rest"],
    tools: ["power", "hr"],
    timers: [interval("40/20 x 10", 40, 20, 10), interval("5:00/5:00 x 5", 300, 300, 5), interval("Soglia 2 x 20:00/5:00", 1200, 300, 2)],
    drills: [
      endurance("Fondo lento", 1, "60 km"), endurance("Soglia", 2, "20:00", 300), endurance("Sweet spot", 3, "15:00", 300), endurance("VO2max", 5, "4:00", 240),
      endurance("Sprint", 6, "0:15", 225), endurance("Salita a bassa cadenza", 5, "6:00", 180), endurance("Agilità ad alta cadenza", 5, "3:00", 120),
      lift("Squat bulgaro", 3, "10", 90), timed("Plank", 3, "1:00", 45),
    ],
  },
  swimming: {
    tests: ["swim-50", "swim-100", "swim-200", "swim-400", "swim-1500", "pull-ups"],
    tools: ["swim"],
    timers: [interval("Elastici a secco 40/20 x 8", 40, 20, 8)],
    drills: [
      endurance("Riscaldamento sciolto", 1, "400 m"), endurance("Ripetute 100 m stile", 10, "100 m", 20), endurance("Ripetute 50 m veloci", 8, "50 m", 45),
      endurance("Serie a ritmo soglia", 5, "200 m", 30), endurance("Gambe con tavoletta", 6, "50 m", 20), endurance("Braccia con pull buoy", 4, "100 m", 20),
      endurance("Tecnica: pugni chiusi", 6, "50 m", 20), endurance("Defaticamento", 1, "200 m"), lift("Extrarotazioni con elastico", 3, "15", 45),
    ],
  },
  triathlon: {
    tests: ["tri-sprint", "tri-olympic", "tri-70-3", "swim-200", "swim-400", "ftp", "run-5k", "run-10k", "hr-max", "hr-rest"],
    tools: ["swim", "power", "run", "race", "hr"],
    timers: [interval("40/20 x 10", 40, 20, 10), interval("3:00/2:00 x 5", 180, 120, 5)],
    drills: [
      endurance("Serie a ritmo soglia", 5, "200 m", 30), endurance("Nuoto continuo", 1, "1500 m"), endurance("Soglia", 2, "20:00", 300), endurance("Lungo in bici", 1, "80 km"),
      endurance("Combinato: bici", 1, "40 km"), endurance("Combinato: corsa dopo la bici", 1, "5 km"), endurance("Ripetute 1000 m", 5, "1 km", 120), endurance("Lungo", 1, "15 km"),
    ],
  },
  football: {
    tests: ["sprint-10", "sprint-30", "yoyo-ir1", "t-test", "cmj", "squat-1rm", "hr-max", "hr-rest"],
    tools: ["vo2", "jump", "hr", "percent"],
    timers: [interval("Intermittente 15/15 x 12", 15, 15, 12), interval("Partitelle 4 x 4:00/3:00", 240, 180, 4)],
    drills: [
      endurance("Sprint ripetuti", 6, "30 m", 30), endurance("Sprint con cambio di direzione", 6, "40 m", 45), timed("Intermittente 15/15", 12, "0:15", 15),
      timed("Partitella 4 contro 4", 4, "4:00", 180), timed("Possesso palla", 3, "5:00", 120), timed("Copenhagen plank", 3, "0:20", 45),
      lift("Nordic hamstring", 3, "5", 120), lift("Balzi monopodalici", 3, "6", 90),
    ],
  },
  basketball: {
    tests: ["cmj", "lane-agility", "sprint-30", "yoyo-ir1", "bench-1rm", "squat-1rm", "hr-max", "hr-rest"],
    tools: ["jump", "vo2", "hr", "percent"],
    timers: [interval("Tiro 10 x 60/30", 60, 30, 10), interval("Quarti 4 x 10:00/2:00", 600, 120, 4)],
    drills: [
      endurance("Suicidi sul campo", 5, "0:30", 60), timed("Scivolamenti difensivi", 5, "0:30", 30), timed("Serie di tiro in movimento", 6, "1:00", 30),
      timed("Contropiede 3 contro 2", 4, "3:00", 90), lift("Salto su box", 4, "5", 90), lift("Drop jump", 4, "5", 120), lift("Trap bar deadlift", 4, "5", 150),
    ],
  },
  volleyball: {
    tests: ["spike-reach", "block-reach", "cmj", "t-test", "medball-throw", "squat-1rm"],
    tools: ["jump", "percent"],
    timers: [interval("Difesa 8 x 30/30", 30, 30, 8), interval("Muro 10 x 15/45", 15, 45, 10)],
    drills: [
      lift("Salti a muro", 5, "6", 90), lift("Rincorsa e salto d'attacco", 5, "5", 90), lift("Drop jump", 4, "5", 120), timed("Difesa e tuffo", 6, "0:30", 45),
      timed("Serie di battute", 4, "3:00", 60), timed("Ricezione", 4, "4:00", 60), lift("Extrarotazioni con elastico", 3, "15", 45), lift("Lanci sopra la testa con palla medica", 4, "8", 60),
    ],
  },
  rugby: {
    tests: ["bronco", "sprint-10", "sprint-30", "squat-1rm", "bench-1rm", "clean-1rm", "cmj", "yoyo-ir1"],
    tools: ["jump", "vo2", "percent"],
    timers: [interval("Contatto 6 x 40/80", 40, 80, 6), interval("Intermittente 15/15 x 12", 15, 15, 12)],
    drills: [
      endurance("Bronco", 1, "1200 m"), endurance("Sprint ripetuti", 6, "40 m", 40), meters("Spinta della slitta", 5, "20 m", 90), timed("Placcaggi allo scudo", 5, "0:40", 80),
      timed("Spinta in mischia", 5, "0:10", 90), lift("Girata al petto", 4, "3", 150), meters("Farmer's carry", 4, "40 m", 90), timed("Isometria del collo", 4, "0:15", 45),
    ],
  },
  tennis: {
    tests: ["serve-speed", "spider-test", "sprint-10", "medball-throw", "cmj", "yoyo-ir1", "hr-max", "hr-rest"],
    tools: ["jump", "vo2", "hr"],
    timers: [interval("Scambi 12 x 15/25", 15, 25, 12), interval("Cesto 8 x 60/60", 60, 60, 8)],
    drills: [
      timed("Cesto: diritto e rovescio", 8, "1:00", 60), timed("Serie di servizi", 5, "3:00", 60), timed("Spostamenti laterali", 8, "0:20", 25), endurance("Sprint a rete", 8, "10 m", 25),
      timed("Split step e reazione", 6, "0:20", 40), lift("Lanci laterali con palla medica", 4, "8", 60), lift("Extrarotazioni con elastico", 3, "15", 45), lift("Affondo laterale", 3, "10", 75),
    ],
  },
  padel: {
    tests: ["smash-speed", "spider-test", "sprint-10", "medball-throw", "cmj", "hr-max", "hr-rest"],
    tools: ["jump", "hr"],
    timers: [interval("Scambi 12 x 20/20", 20, 20, 12), interval("Cesto 8 x 60/60", 60, 60, 8)],
    drills: [
      timed("Uscita di parete", 8, "1:00", 45), timed("Volée a rete", 8, "0:45", 45), timed("Bandeja e víbora", 6, "1:00", 60), timed("Smash", 5, "0:45", 60),
      endurance("Salita a rete e recupero", 8, "20 m", 30), lift("Lanci laterali con palla medica", 4, "8", 60), lift("Extrarotazioni con elastico", 3, "15", 45), lift("Affondo laterale", 3, "10", 75),
    ],
  },
  combat: {
    tests: ["punches-30s", "burpees-3min", "pull-ups", "cooper", "cmj", "dead-hang", "hr-max", "hr-rest"],
    tools: ["hr", "vo2", "jump"],
    timers: [
      interval("Pugilato 3 x 3:00/1:00", 180, 60, 3), interval("Pugilato 10 x 3:00/1:00", 180, 60, 10), interval("Muay thai 5 x 3:00/2:00", 180, 120, 5),
      interval("MMA 3 x 5:00/1:00", 300, 60, 3), interval("Judo 5 x 4:00/2:00", 240, 120, 5),
    ],
    drills: [
      timed("Vuoto", 3, "3:00", 60), timed("Sacco", 5, "3:00", 60), timed("Colpitori", 5, "3:00", 60), timed("Sparring", 4, "3:00", 60), timed("Lotta a terra", 4, "5:00", 120),
      timed("Salto con la corda", 3, "3:00", 60), timed("Isometria del collo", 4, "0:15", 45), lift("Lanci al muro con palla medica", 4, "8", 60), lift("Girata al petto", 4, "3", 150),
    ],
  },
  gymnastics: {
    tests: ["handstand-hold", "l-sit", "pull-ups", "broad-jump", "cmj", "sit-reach", "balance-one-leg"],
    tools: ["jump"],
    timers: [interval("Tenute 8 x 30/30", 30, 30, 8)],
    drills: [
      timed("Verticale al muro", 5, "0:45", 60), timed("Hollow body", 4, "0:30", 45), timed("Arch hold", 4, "0:30", 45), timed("Spaccata", 4, "1:00", 30), timed("Ponte", 4, "0:30", 45),
      lift("Salita alla fune", 4, "2", 120), lift("Leg raise alla spalliera", 4, "8", 60), lift("Salto su box", 4, "6", 90), timed("Progressioni al suolo", 6, "1:30", 90),
    ],
  },
  climbing: {
    tests: ["lead-grade", "boulder-grade", "max-hang", "pull-up-added-1rm", "dead-hang", "front-lever", "pull-ups"],
    tools: ["added"],
    timers: [interval("Sospensioni 7/3 x 6", 7, 3, 6), interval("Sospensioni massimali 10/180 x 5", 10, 180, 5), interval("Boulder 4 x 4:00/4:00", 240, 240, 4)],
    drills: [
      timed("Sospensioni massimali su tacca", 5, "0:10", 180), timed("Sospensioni intermittenti 7/3", 4, "1:00", 180), timed("Boulder al limite", 6, "4:00", 180), timed("4x4 boulder", 4, "4:00", 240),
      timed("Continuità in parete", 3, "15:00", 600), lift("Trazioni zavorrate", 5, "3", 180), lift("Trazioni bloccate", 4, "4", 150), lift("Extrarotazioni con elastico", 3, "15", 45),
    ],
  },
  skiing: {
    tests: ["wall-sit", "side-jumps-60s", "cmj", "squat-1rm", "balance-one-leg", "hr-max", "hr-rest"],
    tools: ["jump", "percent", "hr"],
    timers: [interval("Manche 8 x 45/90", 45, 90, 8), interval("Sedia al muro 5 x 60/60", 60, 60, 5)],
    drills: [
      timed("Sedia al muro", 5, "1:00", 60), timed("Salti laterali", 5, "0:45", 75), timed("Posizione a uovo", 5, "0:45", 60), timed("Equilibrio su tavoletta", 4, "0:45", 30),
      lift("Squat eccentrico lento", 4, "6", 150), lift("Squat bulgaro", 4, "8", 90), lift("Salto su box", 4, "6", 90), lift("Nordic hamstring", 3, "5", 120),
    ],
  },
  "yoga-pilates": {
    tests: ["sit-reach", "balance-one-leg", "plank", "l-sit"],
    tools: [],
    timers: [interval("Posizioni 12 x 60/10", 60, 10, 12), interval("Yin 8 x 3:00/0:20", 180, 20, 8), interval("Respirazione 10:00", 600, 0, 1)],
    drills: [
      timed("Saluto al sole", 5, "2:00", 0), timed("Guerriero II", 2, "1:00", 10), timed("Cane a testa in giù", 3, "1:00", 15), timed("Albero", 2, "1:00", 10), timed("Piegamento in avanti", 2, "1:30", 10),
      timed("Pilates: the hundred", 1, "1:40", 30), timed("Pilates: roll up", 3, "0:45", 20), timed("Ponte", 3, "0:45", 20), timed("Rilassamento finale", 1, "5:00", 0),
    ],
  },
};
export const CONFIGURED_SPORTS = Object.keys(CONFIG);

/** Uno sport aggiunto al catalogo e non ancora descritto qui usa le voci generiche. */
export const sportConfig = (sport: string): SportConfig => CONFIG[sport] ?? GENERIC;

/** Esercizi specifici, nel formato della libreria. */
export const sportDrills = (sport: string | null): LibraryExercise[] =>
  sport ? sportConfig(sport).drills.map(([name, preset], i) => ({ id: `s-${sport}-${i}`, name, group: "Sport", preset })) : [];

/** Sport in cui la distanza ha senso, con la disciplina in cui sommarla. */
export const DISCIPLINES: Record<string, "run" | "bike" | "swim"> = {
  running: "run", "trail-running": "run", athletics: "run", cycling: "bike", swimming: "swim",
};
