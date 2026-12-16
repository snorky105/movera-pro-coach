import { useEffect, useState } from "react";
import { toDay } from "@/lib/dates";

/** Giorno corrente, aggiornato quando si torna su una scheda rimasta aperta da ieri. */
export function useToday() {
  const [today, setToday] = useState(() => toDay(new Date()));
  useEffect(() => {
    const update = () => setToday(toDay(new Date()));
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
    };
  }, []);
  return today;
}
