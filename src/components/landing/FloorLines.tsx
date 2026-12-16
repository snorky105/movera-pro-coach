import type { SportExample } from "@/components/landing/sports";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/**
 * Le linee dello sport scelto, appoggiate sulla riga del lunedì. Disegno in un quadrato 400 x 400;
 * la pista del running è a parte perché prosegue nelle corsie dei giorni (vedi landing.css).
 */
export function FloorLines({ sport }: { sport: SportExample["id"] }) {
  if (sport === "running")
    return (
      <div aria-hidden key={sport} className="floor-fade">
        {range(8).map((i) => <span key={i} className="track-line" style={{ "--i": i } as React.CSSProperties} />)}
      </div>
    );
  return (
    <svg key={sport} aria-hidden viewBox="0 0 400 400" className="floor-lines floor-fade">
      {sport === "bodybuilding" && (
        // Un disco da bilanciere visto di fronte, con le tre prese.
        <>
          {[199, 186, 106, 62, 46, 22].map((r) => <circle key={r} cx="200" cy="200" r={r} />)}
          {[0, 120, 240].map((a) => (
            <path key={a} transform={`rotate(${a} 200 200)`} d="M152 66 A142 142 0 0 1 248 66 A12 12 0 0 1 240 89 A118 118 0 0 0 160 89 A12 12 0 0 1 152 66 Z" />
          ))}
        </>
      )}
      {sport === "hyrox" && (
        // Giro di corsa attorno alle otto stazioni.
        <>
          <rect x="1" y="1" width="398" height="398" rx="90" />
          <rect x="35" y="35" width="330" height="330" rx="58" />
          {range(8).map((i) => (
            <rect key={i} x={i % 2 ? 210 : 70} y={70 + Math.floor(i / 2) * 68} width="120" height="54" rx="3" />
          ))}
        </>
      )}
      {sport === "swimming" && (
        // Corsie viste dall'alto: galleggianti e linea sul fondo con la T.
        <>
          {range(5).map((i) => <path key={i} d={`M${2 + i * 99} 0 V400`} strokeWidth="7" strokeDasharray="16 7" />)}
          {range(4).map((i) => <path key={i} d={`M${51.5 + i * 99} 0 V340 M${33.5 + i * 99} 340 h36`} />)}
        </>
      )}
      {sport === "football" && (
        // Area di rigore con la linea di fondo sulla riga del lunedì.
        <>
          <rect x="1" y="150" width="398" height="249" />
          <rect x="109" y="316" width="182" height="83" />
          <path d="M127 150 A91 91 0 0 1 273 150" />
          <circle cx="200" cy="233" r="3" className="filled" />
          <path d="M0 2 H400 M109 2 A91 91 0 0 0 291 2" />
        </>
      )}
      {sport === "tennis" && (
        <>
          <path d="M60 0 V399 M340 0 V399 M95 0 V399 M305 0 V399 M60 399 H340" />
          <path d="M95 190 H305 M200 190 V0 M200 399 V389" />
          <path d="M40 12 H360" strokeWidth="6" strokeDasharray="4 4" />
        </>
      )}
    </svg>
  );
}
