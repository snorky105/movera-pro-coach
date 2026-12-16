import type { PostgrestError } from "@supabase/supabase-js";

/** Estrae i dati da una risposta Supabase o lancia l'errore (per react-query). */
export function unwrap<T>(res: { data: T; error: PostgrestError | { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

const PAGE = 1000; // massimo di righe per risposta di PostgREST su Supabase

/**
 * Legge tutte le righe di una query a pagine. Senza, i risultati oltre il limite
 * verrebbero tagliati in silenzio. La query deve avere un ordinamento stabile.
 */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: PostgrestError | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const chunk = unwrap(await page(from, from + PAGE - 1)) ?? [];
    rows.push(...chunk);
    if (chunk.length < PAGE) return rows;
  }
}
