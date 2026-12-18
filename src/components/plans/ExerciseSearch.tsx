import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { History, Plus, Star } from "lucide-react";
import { CustomExerciseForm } from "@/components/CustomExerciseForm";
import { SearchCombobox, type SearchFieldProps, type SearchItem } from "@/components/SearchCombobox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ExerciseSearchData } from "@/hooks/useExerciseSearch";
import { searchExercises, shortSets, type Option } from "@/lib/exerciseSearch";
import { normalizeName } from "@/lib/muscles";

type Picked = Pick<Option, "name" | "library" | "recent">;
type Props = SearchFieldProps & {
  search: ExerciseSearchData;
  onPick: (option: Picked) => void;
};

/** Nome dell'esercizio con ricerca nella libreria. Si può sempre scrivere un nome libero. */
export function ExerciseSearch({ search, onPick, ...field }: Props) {
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const text = field.value.trim();
  const getItems = (): SearchItem[] => {
    const found = searchExercises(search.index, field.value);
    const exact = found.some((o) => o.key === normalizeName(text));
    return [
      ...found.map((o) => ({
        key: o.key,
        label: [o.name, o.group, o.favorite && "preferito", o.recent && `ultima volta ${shortSets(o.recent)}`].filter(Boolean).join(", "),
        content: (
          <>
            {o.favorite ? <Star className="h-4 w-4 shrink-0 fill-primary text-primary" /> : o.recent ? <History className="h-4 w-4 shrink-0 text-muted-foreground" /> : <span className="w-4 shrink-0" />}
            <span className="flex-1">{o.name}</span>
            <span className="text-xs text-muted-foreground">{o.recent ? `${shortSets(o.recent)}, ultima volta` : o.group}</span>
          </>
        ),
        run: () => onPick(o),
      })),
      ...(text && !exact
        ? [
            { key: "libero", label: `Usa "${text}"`, content: <><span className="w-4 shrink-0" />Usa "{text}"</>, run: () => onPick({ name: text }) },
            {
              key: "nuovo",
              label: `Crea "${text}" in libreria`,
              content: <><Plus className="h-4 w-4 shrink-0" />Crea "{text}" in libreria</>,
              run: () => setCreating(true),
            },
          ]
        : []),
    ];
  };

  return (
    <>
      <SearchCombobox {...field} listLabel="Esercizi trovati" getItems={getItems} />
      {creating && (
        <Dialog open onOpenChange={setCreating}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Nuovo esercizio</DialogTitle>
              <DialogDescription>Resta nella tua libreria, pronto per le prossime schede.</DialogDescription>
            </DialogHeader>
            <CustomExerciseForm
              initialName={text}
              submitLabel="Crea e usa"
              onCancel={() => setCreating(false)}
              onSaved={(library) => {
                setCreating(false);
                queryClient.invalidateQueries({ queryKey: ["custom-exercises"] });
                onPick({ name: library.name, library });
              }}
            />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
