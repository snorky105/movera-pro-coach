import { normalizeName } from "@/lib/muscles";

type Row = { exercise_name: string; kind: string; continues?: boolean };

/**
 * Un esercizio con serie diverse (2 x 6-8 e poi 3 x 10-12) è salvato come più righe di fila: dalla
 * seconda in poi `continues` è vero. Nome e tipo si ricontrollano: se la riga prima è stata tolta
 * o cambiata da un'app non aggiornata, quella dopo torna a essere un esercizio a sé.
 */
export function groupExercises<T extends Row>(rows: T[]): T[][] {
  const groups: T[][] = [];
  for (const row of rows) {
    const group = groups[groups.length - 1];
    if (row.continues && group && group[0].kind === row.kind && normalizeName(group[0].exercise_name) === normalizeName(row.exercise_name))
      group.push(row);
    else groups.push([row]);
  }
  return groups;
}
