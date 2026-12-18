import type { Defaults } from "@/lib/exerciseSearch";
import type { PlanHeader } from "@/lib/planForm";
import type { BlockForm } from "@/lib/workoutForm";

/** Tutto ciò che si scrive nell'editor di una scheda: è anche il contenuto della bozza. */
export type EditorState = { header: PlanHeader; sport: string | null; blocks: BlockForm[]; defaults: Defaults };

export const isEditorState = (value: unknown): value is EditorState => {
  const s = value as EditorState | null;
  return (
    !!s?.header && !!s.defaults && Array.isArray(s.blocks) &&
    s.blocks.every((b) => Array.isArray(b.exercises) && b.exercises.every((e) => Array.isArray(e.groups) && e.groups.length > 0))
  );
};

/** Un caricamento interrotto non riprende: il file andrà scelto di nuovo. */
export const settled = (s: EditorState): EditorState => ({
  ...s,
  blocks: s.blocks.map((b) => ({ ...b, exercises: b.exercises.map((e) => ({ ...e, uploading: false })) })),
});
