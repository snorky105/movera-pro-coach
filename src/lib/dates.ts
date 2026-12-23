import { format } from "date-fns";
import { it } from "date-fns/locale";

const DAY_MS = 86_400_000;

/** Giorno locale in formato 'yyyy-MM-dd' (toISOString darebbe il giorno UTC). */
export const toDay = (d: Date) => format(d, "yyyy-MM-dd");

/** Aritmetica su giorni di calendario in UTC: immune ai cambi di ora legale. */
export const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/** Accetta sia un giorno 'yyyy-MM-dd' sia un timestamp ISO. */
export const formatDate = (value: string, pattern = "d MMM yyyy") =>
  format(new Date(value.length === 10 ? `${value}T00:00:00` : value), pattern, { locale: it });

/** Es. "Mercoledì 23 dicembre", per intestazioni che iniziano con il giorno. */
export const dayTitle = (day: string) => {
  const text = formatDate(day, "EEEE d MMMM");
  return text.charAt(0).toUpperCase() + text.slice(1);
};
