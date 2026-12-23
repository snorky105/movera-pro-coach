import { useVolumeRules } from "@/hooks/useVolumeRules";
import { formatNumber } from "@/lib/numbers";
import { musclesIn, volumeOf } from "@/lib/training";
import { againstTarget, rulesText } from "@/lib/volumeRules";

/** Serie settimanali per muscolo di una scheda, se ogni giorno si fa una volta. */
export function VolumeSummary({ blocks, athleteId }: { blocks: { exercises: Parameters<typeof volumeOf>[0] }[]; athleteId?: string }) {
  const rules = useVolumeRules(athleteId);
  const volume = volumeOf(blocks.flatMap((b) => b.exercises), rules);
  const muscles = musclesIn(volume);
  // Con più giorni si legge anche quante volte a settimana torna ogni muscolo.
  const days = blocks.map((b) => volumeOf(b.exercises, rules).sets);
  const times = (m: (typeof muscles)[number]) => days.filter((d) => d[m]).length;
  if (!muscles.length && !volume.unknown.length) return null;
  return (
    <section aria-label="Serie settimanali per muscolo" className="rounded-md bg-muted px-4 py-3 space-y-2">
      <p className="text-sm font-medium">Serie a settimana per muscolo</p>
      {muscles.length > 0 && (
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {muscles.map((m) => (
            <li key={m}>
              {m} <strong className="tabular-nums">{formatNumber(volume.sets[m]!)}</strong>
              {blocks.length > 1 && <span className="text-muted-foreground"> in {times(m)} {times(m) === 1 ? "giorno" : "giorni"}</span>}
              {rules.targets[m] && (
                <span className="text-muted-foreground">, {againstTarget(volume.sets[m]!, rules.targets[m])} l'obiettivo {rules.targets[m]!.map((n) => formatNumber(n)).join("-")}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {volume.unknown.length > 0 && (
        <p className="text-sm">Senza muscolo, quindi non contati: {volume.unknown.join(", ")}.</p>
      )}
      <p className="text-xs text-muted-foreground">
        Se ogni giorno si fa una volta a settimana. {rulesText(rules)}
      </p>
    </section>
  );
}
