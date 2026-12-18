import { supabase } from "@/integrations/supabase/client";

/** Chiama una Edge Function. I suoi errori sono già scritti per l'utente; `fallback` copre gli altri. */
export async function callFunction<T>(name: string, body: Record<string, unknown>, fallback: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data;
  const response = (error as { context?: unknown }).context;
  const answer = response instanceof Response ? await response.json().catch(() => null) : null;
  throw new Error(answer?.error ?? fallback);
}
