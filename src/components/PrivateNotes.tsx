import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { AssignmentType } from "@/lib/assignments";
import { formatDate } from "@/lib/dates";
import { unwrap } from "@/lib/query";

const MAX = 5000;
const TABLES = { coaching: "coaching_notes", nutrition: "nutrition_notes" } as const;
type NotesTable = (typeof TABLES)[AssignmentType];
type Note = { id: string; content: string; created_at: string };

const onError = (e: Error) =>
  toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" });

/** Appunti del professionista su un atleta: li legge solo chi li ha scritti. */
export function PrivateNotes({ athleteId, type }: { athleteId: string; type: AssignmentType }) {
  const { user } = useAuth();
  const table = TABLES[type];
  const queryKey = [table, user?.id, athleteId];
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const { data, isPending, error } = useQuery({
    queryKey,
    queryFn: async (): Promise<Note[]> =>
      unwrap(
        await supabase
          .from(table)
          .select("id, content, created_at")
          .eq("athlete_id", athleteId)
          .order("created_at", { ascending: false }),
      ),
  });
  const add = useMutation({
    mutationFn: async () => {
      unwrap(await supabase.from(table).insert({ athlete_id: athleteId, content: text.trim() }));
    },
    onSuccess: () => {
      toast({ title: "Nota salvata" });
      setText("");
    },
    onError,
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });

  return (
    <Card className="p-6 border-border/60">
      <h2 className="font-display text-xl font-semibold">Note private</h2>
      <p className="text-sm text-muted-foreground mt-0.5 mb-5">
        Le leggi solo tu: non le vedono né l'atleta né gli altri professionisti. Non le vedi più se smetti di seguirlo.
      </p>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) add.mutate();
        }}
      >
        <Label htmlFor="new-note" className="sr-only">Nuova nota</Label>
        <Textarea id="new-note" rows={3} maxLength={MAX} placeholder="Scrivi una nota..." value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" disabled={!text.trim() || add.isPending}>
          {add.isPending ? "Salvataggio..." : "Aggiungi nota"}
        </Button>
      </form>
      {error ? (
        <p className="mt-6 text-sm text-destructive">Errore caricamento: {error.message}</p>
      ) : isPending ? (
        <Skeleton className="mt-6 h-32" />
      ) : data.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">Nessuna nota su questo atleta.</p>
      ) : (
        <ul className="mt-6 divide-y divide-border/60 border-t border-border/60">
          {data.map((n) => <NoteRow key={n.id} note={n} table={table} queryKey={queryKey} />)}
        </ul>
      )}
    </Card>
  );
}

function NoteRow({ note, table, queryKey }: { note: Note; table: NotesTable; queryKey: unknown[] }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null);
  // L'RLS non dà errore su righe non modificabili: ne cambia zero.
  const requireRow = (rows: unknown[]) => {
    if (!rows.length) throw new Error("Nota non trovata o non modificabile.");
  };
  const options = { onError, onSettled: () => queryClient.invalidateQueries({ queryKey }) };
  const update = useMutation({
    mutationFn: async (content: string) =>
      requireRow(unwrap(await supabase.from(table).update({ content }).eq("id", note.id).select("id"))),
    onSuccess: () => setDraft(null),
    ...options,
  });
  const remove = useMutation({
    mutationFn: async () => requireRow(unwrap(await supabase.from(table).delete().eq("id", note.id).select("id"))),
    ...options,
  });
  const date = formatDate(note.created_at, "d MMM yyyy, HH:mm");

  return (
    <li className="py-4 space-y-2">
      <p className="text-xs text-muted-foreground">{date}</p>
      {draft === null ? (
        <>
          <p className="text-sm whitespace-pre-line break-words">{note.content}</p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setDraft(note.content)}>Modifica</Button>
            <ConfirmButton
              size="sm"
              variant="ghost"
              disabled={remove.isPending}
              title="Eliminare la nota?"
              description="Verrà eliminata definitivamente."
              confirmLabel="Elimina"
              onConfirm={() => remove.mutate()}
            >
              Elimina
            </ConfirmButton>
          </div>
        </>
      ) : (
        <>
          <Textarea aria-label={`Nota del ${date}`} rows={4} maxLength={MAX} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="flex gap-2">
            <Button size="sm" disabled={!draft.trim() || update.isPending} onClick={() => update.mutate(draft.trim())}>
              Salva nota
            </Button>
            <Button size="sm" variant="ghost" disabled={update.isPending} onClick={() => setDraft(null)}>Annulla</Button>
          </div>
        </>
      )}
    </li>
  );
}
