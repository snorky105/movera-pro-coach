import { LibraryPage } from "@/components/LibraryPage";
import { FoodForm } from "@/components/nutrition/FoodForm";
import { useFoods } from "@/hooks/useFoods";
import { deleteFood } from "@/lib/foods";
import { nutrientText } from "@/lib/macros";

/** Area nutrizionista: alimenti aggiunti al catalogo comune, visibili solo a chi li ha creati. */
export default function Alimenti() {
  const { foods, error, ready } = useFoods();
  return (
    <LibraryPage
      title="I miei alimenti"
      description="Prodotti che mancano nel catalogo. Li vedi solo tu e li trovi nella ricerca, dentro l'editor dei piani."
      newLabel="Nuovo alimento"
      empty={`Nessun alimento tuo. Il catalogo comune ne ha già ${foods.length}: aggiungi solo quelli che mancano.`}
      query={{ data: foods.filter((f) => f.own), isPending: !ready, error }}
      nameOf={(f) => f.name}
      summary={(f) => `${f.category ?? "Altro"}. Per 100 g: ${nutrientText(f.per_100)}`}
      remove={{ fn: deleteFood, queryKey: ["foods"], title: "Eliminare l'alimento?", done: "Alimento eliminato", warning: "I piani e le ricette che lo usano non cambiano." }}
      editor={(f, close) => <FoodForm food={f} onSaved={close} onClose={close} />}
    />
  );
}
