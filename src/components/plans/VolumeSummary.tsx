import { formatNumber } from "@/lib/numbers";
import { musclesIn, volumeOf } from "@/lib/training";

/** Serie settimanali per muscolo di una scheda, se ogni giorno si fa una volta. */
export function VolumeSummary({ blocks }: { blocks: { exercises: Parameters<typeof volumeOf>[0] }[] }) {
  const volume = volumeOf(blocks.flatMap((b) => b.exercises));
  const muscles = musclesIn(volume);
  if (!muscles.length && !volume.unknown.length) return null;
  return (
    <section aria-label="Serie settimanali per muscolo" className="rounded-md bg-muted px-4 py-3 space-y-2">
      <p className="text-sm font-medium">Serie a settimana per muscolo</p>
      {muscles.length > 0 && (
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {muscles.map((m) => (
            <li key={m}>{m} <strong className="tabular-nums">{formatNumber(volume.sets[m]!)}</strong></li>
          ))}
        </ul>
      )}
      {volume.unknown.length > 0 && (
        <p className="text-sm">Senza muscolo, quindi non contati: {volume.unknown.join(", ")}.</p>
      )}
      <p className="text-xs text-muted-foreground">
        Se ogni giorno si fa una volta a settimana. I muscoli secondari contano mezza serie.
      </p>
    </section>
  );
}
