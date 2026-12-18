import { useEffect, useId, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { History, Plus, Star } from "lucide-react";
import { CustomExerciseForm } from "@/components/CustomExerciseForm";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ExerciseSearchData } from "@/hooks/useExerciseSearch";
import { searchExercises, shortSets, type Option } from "@/lib/exerciseSearch";
import { normalizeName } from "@/lib/muscles";
import { cn } from "@/lib/utils";

type Picked = Pick<Option, "name" | "library" | "recent">;
type Props = {
  label: string;
  value: string;
  search: ExerciseSearchData;
  onChange: (text: string) => void;
  onPick: (option: Picked) => void;
  /** Invio quando non c'è niente da scegliere. */
  onEnter?: () => void;
  /** Campo per aggiungere: entrando propone subito preferiti e recenti. */
  suggest?: boolean;
  invalid?: boolean;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  inputRef?: React.Ref<HTMLInputElement>;
};

/** Nome dell'esercizio con ricerca nella libreria. Si può sempre scrivere un nome libero. */
export function ExerciseSearch({ label, value, search, onChange, onPick, onEnter, suggest = false, invalid, placeholder, className, autoFocus, inputRef }: Props) {
  const queryClient = useQueryClient();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [creating, setCreating] = useState(false);
  const text = value.trim();
  const found = open ? searchExercises(search.index, value) : [];
  const exact = found.some((o) => o.key === normalizeName(text));

  const choose = (option: Picked) => {
    onPick(option);
    setOpen(false);
    setActive(0);
  };
  const items: { key: string; content: React.ReactNode; label: string; run: () => void }[] = [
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
      run: () => choose(o),
    })),
    ...(text && !exact
      ? [
          { key: "libero", label: `Usa "${text}"`, content: <><span className="w-4 shrink-0" />Usa "{text}"</>, run: () => choose({ name: text }) },
          {
            key: "nuovo",
            label: `Crea "${text}" in libreria`,
            content: <><Plus className="h-4 w-4 shrink-0" />Crea "{text}" in libreria</>,
            run: () => {
              setOpen(false);
              setCreating(true);
            },
          },
        ]
      : []),
  ];
  const current = Math.min(active, items.length - 1);
  const shown = open && items.length > 0;
  const list = useRef<HTMLUListElement>(null);
  // In fondo alla pagina l'elenco resterebbe nascosto sotto la barra dei pulsanti.
  useEffect(() => {
    if (shown) list.current?.scrollIntoView?.({ block: "nearest" });
  }, [shown, items.length]);
  useEffect(() => {
    if (shown) list.current?.children[current]?.scrollIntoView?.({ block: "nearest" });
  }, [shown, current]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) setOpen(true);
      else setActive((current + (e.key === "ArrowDown" ? 1 : -1) + items.length) % Math.max(items.length, 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      // A campo vuoto Invio non sceglie un recente per sbaglio, a meno di averlo indicato con le frecce.
      if (shown && (text || active > 0)) items[current].run();
      else onEnter?.();
    } else if (e.key === "Escape" && shown) setOpen(false);
  };

  return (
    <div className={cn("relative", className)}>
      <Input
        ref={inputRef}
        role="combobox"
        aria-label={label}
        aria-expanded={shown}
        aria-controls={`${id}-elenco`}
        aria-autocomplete="list"
        aria-activedescendant={shown ? `${id}-${current}` : undefined}
        aria-invalid={invalid || undefined}
        className="font-medium aria-[invalid=true]:border-destructive"
        autoComplete="off"
        enterKeyHint="done"
        maxLength={200}
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={value}
        onFocus={() => suggest && setOpen(true)}
        onClick={() => suggest && setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
      />
      {shown && (
        <ul
          ref={list}
          id={`${id}-elenco`}
          role="listbox"
          aria-label="Esercizi trovati"
          className="absolute left-0 top-full z-30 mt-1 max-h-72 w-full min-w-72 overflow-y-auto rounded-md scroll-mb-4 border bg-popover p-1 text-popover-foreground shadow-md"
        >
          {items.map((item, i) => (
            <li
              key={item.key}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === current}
              aria-label={item.label}
              className={cn("flex cursor-pointer items-center gap-2 rounded-sm px-2 py-2 text-sm", i === current && "bg-accent text-accent-foreground")}
              // Il campo resta attivo: con un clic si sceglie e si continua a scrivere.
              onMouseDown={(e) => e.preventDefault()}
              onMouseMove={() => i !== current && setActive(i)}
              onClick={item.run}
            >
              {item.content}
            </li>
          ))}
        </ul>
      )}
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
                choose({ name: library.name, library });
              }}
            />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
