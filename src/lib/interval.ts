/** Durate in secondi. Dopo l'ultimo giro non c'è recupero. */
export type Interval = { label: string; work: number; rest: number; rounds: number };

export const PREPARE = 10;

export type Phase = { name: "prepare" | "work" | "rest" | "done"; round: number; left: number };

export const totalSeconds = (i: Interval) => i.work * i.rounds + i.rest * (i.rounds - 1);

/** Fase del timer dopo `elapsed` secondi dall'avvio, preparazione compresa. */
export function phaseAt(i: Interval, elapsed: number): Phase {
  if (elapsed < PREPARE) return { name: "prepare", round: 1, left: PREPARE - elapsed };
  const t = elapsed - PREPARE;
  if (t >= totalSeconds(i)) return { name: "done", round: i.rounds, left: 0 };
  const round = Math.floor(t / (i.work + i.rest));
  const inside = t - round * (i.work + i.rest);
  return inside < i.work
    ? { name: "work", round: round + 1, left: i.work - inside }
    : { name: "rest", round: round + 1, left: i.work + i.rest - inside };
}
