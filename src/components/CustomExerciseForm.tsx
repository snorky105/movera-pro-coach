import { useState } from "react";
import { VideoFields } from "@/components/plans/VideoFields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { addCustomExercise, MUSCLE_GROUPS, updateCustomExercise, type LibraryExercise, type MuscleGroup } from "@/lib/exercises";
import { NO_VIDEO, videoError, videoForm } from "@/lib/exerciseVideo";

type Props = {
  /** Esercizio personale da modificare; assente = nuovo. */
  exercise?: LibraryExercise;
  initialName?: string;
  submitLabel: string;
  onSaved: (exercise: LibraryExercise) => void;
  onCancel?: () => void;
};

/** Nome, gruppo muscolare e video di un esercizio personale. */
export function CustomExerciseForm({ exercise, initialName = "", submitLabel, onSaved, onCancel }: Props) {
  const { user } = useAuth();
  const [name, setName] = useState(exercise?.name ?? initialName);
  const [group, setGroup] = useState<MuscleGroup>(
    !exercise ? "Petto" : exercise.group === "Gambe" || exercise.group === "Sport" ? "Quadricipiti" : exercise.group,
  );
  const [video, setVideo] = useState(exercise ? videoForm(exercise) : NO_VIDEO);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving || !user) return;
    const problem = name.trim() ? videoError(name.trim(), video) : "Scrivi il nome dell'esercizio.";
    if (problem) {
      toast({ title: "Controlla i dati", description: problem, variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const values = { name: name.trim(), group, video };
      const saved = exercise ? await updateCustomExercise(exercise.id, values) : await addCustomExercise(user.id, values);
      toast({ title: exercise ? "Esercizio aggiornato" : "Esercizio aggiunto alla libreria", description: saved.name });
      if (!exercise) {
        setName("");
        setVideo(NO_VIDEO);
      }
      onSaved(saved);
    } catch (e) {
      toast({ title: "Salvataggio non riuscito", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="w-full space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[1fr,180px]">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium">Nome dell'esercizio</span>
          <Input placeholder="Es. Pull over manubrio" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus={!!onCancel} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium">Gruppo muscolare</span>
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={group}
            onChange={(e) => setGroup(e.target.value as MuscleGroup)}
          >
            {MUSCLE_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
      </div>
      <VideoFields name={name.trim()} value={video} onChange={(patch) => setVideo((v) => ({ ...v, ...patch }))} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={saving || video.uploading}>{saving ? "Salvataggio..." : submitLabel}</Button>
        {onCancel && <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Annulla</Button>}
      </div>
    </form>
  );
}
