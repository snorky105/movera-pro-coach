import { useEffect, useRef, useState } from "react";

const EDGE = 48;

/**
 * Riordino di un elenco con mouse, dito o tastiera. Durante il trascinamento una linea mostra
 * dove finirà la riga; l'ordine cambia al rilascio. `listRef` va sull'elenco, con una riga per figlio.
 */
export function useReorder<T extends HTMLElement>(onMove: (from: number, to: number) => void) {
  const listRef = useRef<T>(null);
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  const start = (from: number, event: React.PointerEvent) => {
    if (event.button !== 0 || !listRef.current) return;
    event.preventDefault();
    stop.current?.();
    let y = event.clientY;
    let to = from;
    const scroller = listRef.current.closest<HTMLElement>("[data-scroll]");
    const update = () => {
      // Il posto è il numero di altre righe che stanno sopra il puntatore.
      to = [...(listRef.current?.children ?? [])].filter((row, i) => {
        const { top, height } = row.getBoundingClientRect();
        return i !== from && top + height / 2 < y;
      }).length;
      setDrag((d) => (d?.to === to ? d : { from, to }));
    };
    const onPointerMove = (e: PointerEvent) => {
      y = e.clientY;
      update();
    };
    const end = (commit: boolean) => {
      stop.current?.();
      setDrag(null);
      if (commit && to !== from) onMove(from, to);
    };
    const onUp = () => end(true);
    const onCancel = () => end(false);
    // Vicino al bordo l'elenco scorre anche a dito fermo.
    const timer = setInterval(() => {
      const box = scroller?.getBoundingClientRect();
      if (!box) return;
      const step = y < box.top + EDGE ? -10 : y > box.bottom - EDGE ? 10 : 0;
      if (!step) return;
      scroller!.scrollTop += step;
      update();
    }, 30);
    // Sulla finestra: se la riga si muove il pulsante perderebbe il puntatore.
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    stop.current = () => {
      clearInterval(timer);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      stop.current = null;
    };
    setDrag({ from, to });
  };

  return {
    listRef,
    move: onMove,
    handle: (index: number) => ({
      onPointerDown: (e: React.PointerEvent) => start(index, e),
      onKeyDown: (e: React.KeyboardEvent) => {
        const step = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
        if (!step) return;
        e.preventDefault();
        onMove(index, index + step);
      },
    }),
    rowClass: (index: number) => {
      if (!drag) return "";
      if (index === drag.from) return "opacity-50";
      if (index !== drag.to) return "";
      return drag.to < drag.from ? "shadow-[inset_0_2px_0_hsl(var(--primary))]" : "shadow-[inset_0_-2px_0_hsl(var(--primary))]";
    },
  };
}
export type Reorder = Pick<ReturnType<typeof useReorder>, "move" | "handle" | "rowClass">;
