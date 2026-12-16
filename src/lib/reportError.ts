import { supabase } from "@/integrations/supabase/client";

export type ErrorSource = "render" | "script" | "query" | "mutation" | "email";

const MAX_PER_PAGE_LOAD = 10;
const seen = new Set<string>();

/** Toglie email, token, id e parametri degli URL: nel log non devono finire dati personali. */
export const scrub = (text: string) =>
  text
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)*/g, "[email]")
    .replace(/eyJ[\w-]+\.[\w-]+(\.[\w-]+)?/g, "[token]")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "[id]")
    .replace(/(https?:\/\/[^\s?#)]+)[?#][^\s)]*/g, "$1");

// Rumore che non dipende dall'app: estensioni del browser, rete assente, richieste annullate.
const IGNORED = /^Script error\.?$|ResizeObserver loop|Failed to fetch|NetworkError|Load failed|AbortError|aborted/i;
const EXTENSION = /(chrome|moz|safari-web)-extension:\/\//;

/** Segnala un errore all'admin. Non lancia mai e non mostra nulla all'utente. */
export function reportError(source: ErrorSource, error: unknown, extraStack = "") {
  try {
    const e = error as { message?: unknown; stack?: unknown; name?: unknown } | null | undefined;
    const message = scrub(String(e?.message ?? error ?? "")).slice(0, 500);
    const stack = scrub([typeof e?.stack === "string" ? e.stack : "", extraStack].filter(Boolean).join("\n")).slice(0, 4000);
    if (!message || IGNORED.test(message) || e?.name === "AbortError" || EXTENSION.test(stack)) return;

    const path = scrub(window.location.pathname);
    const key = `${source}|${message}|${path}`;
    if (seen.has(key) || seen.size >= MAX_PER_PAGE_LOAD) return;
    seen.add(key);

    supabase
      .rpc("report_error", {
        p_source: source,
        p_message: message,
        p_stack: stack || null,
        p_path: path,
        p_user_agent: navigator.userAgent,
      })
      .then(
        ({ error: failed }) => failed && console.warn("Errore non registrato:", failed.message),
        (failed) => console.warn("Errore non registrato:", failed),
      );
  } catch (failed) {
    console.warn("Errore non registrato:", failed);
  }
}

/** Errori fuori da React e promesse senza gestore. Da chiamare una volta all'avvio. */
export function watchGlobalErrors() {
  window.addEventListener("error", (e) => reportError("script", e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => reportError("script", e.reason));
}
