import { useEffect, useRef } from "react";
import { ALL_SPORTS } from "@/components/landing/sports";

const HALF = Math.ceil(ALL_SPORTS.length / 2);
const ROWS = [ALL_SPORTS.slice(0, HALF), ALL_SPORTS.slice(HALF)];

/** Due righe di sport che scorrono in versi opposti insieme alla pagina: ferme quando ci si ferma. */
export function SportStrip() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const move = () => {
      frame = 0;
      const { top, height } = el.getBoundingClientRect();
      const seen = Math.min(1, Math.max(0, (innerHeight - top) / (innerHeight + height)));
      [...el.children].forEach((row, i) => {
        const room = Math.max(0, row.scrollWidth - el.clientWidth);
        (row as HTMLElement).style.transform = `translate3d(${-room * (i ? 1 - seen : seen)}px, 0, 0)`;
      });
    };
    const ask = () => { frame ||= requestAnimationFrame(move); };
    move();
    addEventListener("scroll", ask, { passive: true });
    addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", ask);
      removeEventListener("resize", ask);
    };
  }, []);
  return (
    <div ref={root} className="strip">
      {ROWS.map((row) => <ul key={row[0]}>{row.map((s) => <li key={s}>{s}</li>)}</ul>)}
    </div>
  );
}
