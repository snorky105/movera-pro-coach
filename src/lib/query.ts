import type { PostgrestError } from "@supabase/supabase-js";

/** Estrae i dati da una risposta Supabase o lancia l'errore (per react-query). */
export function unwrap<T>(res: { data: T; error: PostgrestError | { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}
