import { LibraryPage } from "@/components/LibraryPage";
import { RecipeEditor } from "@/components/nutrition/RecipeEditor";
import { useAuth } from "@/hooks/useAuth";
import { useRecipes } from "@/hooks/useRecipes";
import { nutrientText } from "@/lib/macros";
import { count, formatNumber } from "@/lib/numbers";
import { deleteRecipe, perServing, recipesKey } from "@/lib/recipes";

/** Area nutrizionista: ricette proprie, da usare nei piani come un alimento. */
export default function Ricette() {
  const { user } = useAuth();
  return (
    <LibraryPage
      title="Ricette"
      description="Scrivi una ricetta una volta: nei piani la aggiungi a porzioni e nella spesa diventa la lista degli ingredienti."
      newLabel="Nuova ricetta"
      empty="Nessuna ricetta. Creane una e la troverai nella ricerca degli alimenti, dentro l'editor dei piani."
      query={useRecipes()}
      nameOf={(r) => r.title}
      summary={(r) =>
        [count(r.servings, "porzione", "porzioni"), r.prep_min && `${r.prep_min} min`, `a porzione ${nutrientText(perServing(r))}`].filter(Boolean).join(", ")
      }
      content={(r) => (
        <div className="space-y-3 text-sm">
          <ul>{r.ingredients.map((i, n) => <li key={n}>{i.name}, {formatNumber(i.grams)} g</li>)}</ul>
          {r.instructions && <p className="whitespace-pre-line text-muted-foreground">{r.instructions}</p>}
        </div>
      )}
      remove={{
        fn: deleteRecipe, queryKey: recipesKey(user?.id), title: "Eliminare la ricetta?", done: "Ricetta eliminata",
        warning: "I piani che la usano non cambiano.",
      }}
      editor={(r, close) => <RecipeEditor recipe={r} onClose={close} />}
    />
  );
}
