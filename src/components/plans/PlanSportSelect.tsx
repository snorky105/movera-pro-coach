import { useQuery } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { useSports } from "@/hooks/useSports";
import { fetchOwnProfile, ownProfileKey } from "@/lib/directory";

const NONE = "-"; // non è un id valido del catalogo

/** Sport della scheda. Al coach propone per primi quelli che segue. */
export function PlanSportSelect({ value, onChange }: { value: string | null; onChange: (sport: string | null) => void }) {
  const { user, activeRole } = useAuth();
  const { sports } = useSports();
  const profile = useQuery({
    queryKey: ownProfileKey(user?.id, "coach"),
    queryFn: () => fetchOwnProfile(user!.id, "coach"),
    enabled: !!user && activeRole === "coach",
  });
  const followed = profile.data?.sports ?? [];
  const mine = sports.filter((s) => followed.includes(s.id));
  const others = sports.filter((s) => !followed.includes(s.id));
  const items = (list: typeof sports) => list.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>);

  return (
    <div className="space-y-1.5 sm:max-w-xs">
      <Label htmlFor="plan-sport" className="text-xs">Sport (facoltativo)</Label>
      <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)}>
        <SelectTrigger id="plan-sport"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>Nessuno sport</SelectItem>
          {mine.length > 0 && <SelectGroup><SelectLabel>I tuoi sport</SelectLabel>{items(mine)}</SelectGroup>}
          <SelectGroup>
            {mine.length > 0 && <SelectLabel>Altri sport</SelectLabel>}
            {items(others)}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
}
