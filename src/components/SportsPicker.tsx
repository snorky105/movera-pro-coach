import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSports } from "@/hooks/useSports";

export type SportsValue = { sports: string[]; specialized_sports: string[] };

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/** Sport seguiti dal coach e, tra questi, quelli in cui è specializzato. */
export function SportsPicker({ value, onChange }: { value: SportsValue; onChange: (next: SportsValue) => void }) {
  const { sports, error, nameOf } = useSports();
  if (error) return <p className="text-sm text-destructive">Sport non disponibili: {error.message}</p>;
  return (
    <div className="space-y-4">
      <div role="group" aria-label="Sport che segui" className="space-y-2">
        <p className="text-xs font-medium">Sport che segui</p>
        <div className="flex flex-wrap gap-1.5">
          {sports.map(({ id, name }) => (
            <Button
              key={id}
              type="button"
              size="sm"
              className="h-8 text-xs"
              variant={value.sports.includes(id) ? "default" : "outline"}
              aria-pressed={value.sports.includes(id)}
              onClick={() =>
                onChange({
                  sports: toggle(value.sports, id),
                  specialized_sports: value.specialized_sports.filter((x) => x !== id),
                })
              }
            >
              {name}
            </Button>
          ))}
        </div>
      </div>
      {value.sports.length > 0 && (
        <div role="group" aria-label="Specializzazioni" className="space-y-2">
          <p className="text-xs font-medium">In quali sei specializzato?</p>
          <div className="flex flex-wrap gap-1.5">
            {value.sports.map((id) => {
              const on = value.specialized_sports.includes(id);
              return (
                <Button
                  key={id}
                  type="button"
                  size="sm"
                  className="h-8 text-xs gap-1.5"
                  variant={on ? "default" : "outline"}
                  aria-pressed={on}
                  onClick={() => onChange({ ...value, specialized_sports: toggle(value.specialized_sports, id) })}
                >
                  <Star className="h-3 w-3" /> {nameOf(id)}
                </Button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
