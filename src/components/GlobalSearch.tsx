import { useEffect, useState } from "react";
import { Search, UserRound } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import { useLinkedAthletes } from "@/hooks/useLinkedAthletes";
import { NAV } from "@/lib/navigation";
import { ROLE_HOME } from "@/lib/roles";

/** Ricerca rapida tra i propri atleti e le pagine dell'area in uso. Si apre anche con Ctrl+K. */
export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { activeRole } = useAuth();
  const { data } = useLinkedAthletes();
  const athletes = activeRole === "coach" || activeRole === "nutrizionista" ? (data?.athletes ?? []) : [];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key?.toLowerCase() !== "k" || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      setOpen((o) => !o);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!activeRole) return null;
  const go = (url: string) => {
    setOpen(false);
    navigate(url);
  };
  return (
    <>
      <Button
        variant="ghost"
        className="flex-1 max-w-md h-9 justify-start gap-2.5 bg-muted/50 font-normal text-muted-foreground min-w-0"
        onClick={() => setOpen(true)}
      >
        <Search className="h-4 w-4 shrink-0" />
        <span className="truncate">{athletes.length ? "Cerca atleti e pagine..." : "Cerca una pagina..."}</span>
        <kbd className="ml-auto hidden md:inline text-xs">Ctrl K</kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <DialogTitle className="sr-only">Cerca</DialogTitle>
        <DialogDescription className="sr-only">Scrivi un nome e premi Invio per aprirlo.</DialogDescription>
        <CommandInput placeholder="Cerca..." />
        <CommandList>
          <CommandEmpty>Nessun risultato.</CommandEmpty>
          {athletes.length > 0 && (
            <CommandGroup heading="Atleti">
              {athletes.map((a) => (
                // L'id in coda distingue gli omonimi.
                <CommandItem key={a.id} value={`${a.name} ${a.id}`} onSelect={() => go(`${ROLE_HOME[activeRole]}/atleti/${a.id}`)}>
                  <UserRound className="mr-2 h-4 w-4" /> {a.name}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          <CommandGroup heading="Pagine">
            {NAV[activeRole].flatMap((g) => g.items).map((p) => (
              <CommandItem key={p.url} value={p.title} onSelect={() => go(p.url)}>
                <p.icon className="mr-2 h-4 w-4" /> {p.title}
              </CommandItem>
            ))}
            <CommandItem value="Il mio account" onSelect={() => go("/app/account")}>
              <UserRound className="mr-2 h-4 w-4" /> Il mio account
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
