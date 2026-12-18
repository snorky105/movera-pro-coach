import { useEffect, useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type SearchItem = { key: string; content: React.ReactNode; label: string; run: () => void };
export type SearchFieldProps = {
  label: string;
  value: string;
  onChange: (text: string) => void;
  /** Invio quando non c'è niente da scegliere. */
  onEnter?: () => void;
  /** Campo per aggiungere: entrando apre subito l'elenco. */
  suggest?: boolean;
  invalid?: boolean;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  inputRef?: React.Ref<HTMLInputElement>;
};

/** Campo di testo con elenco di scelte, usabile da tastiera. Le voci si calcolano solo a elenco aperto. */
export function SearchCombobox({ label, value, onChange, onEnter, suggest = false, invalid, placeholder, className, autoFocus, inputRef, listLabel, getItems }: SearchFieldProps & {
  listLabel: string;
  getItems: () => SearchItem[];
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const text = value.trim();
  const items = open ? getItems() : [];
  const choose = (item: SearchItem) => {
    item.run();
    setOpen(false);
    setActive(0);
  };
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
      if (shown && (text || active > 0)) choose(items[current]);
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
          aria-label={listLabel}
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
              onClick={() => choose(item)}
            >
              {item.content}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
