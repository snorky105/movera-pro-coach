import { cn } from "@/lib/utils";

/** Contenitore di ogni pagina interna: stessi margini ovunque. `narrow` per testi, moduli ed elenchi brevi. */
export function Page({ width = "wide", children }: { width?: "wide" | "narrow"; children: React.ReactNode }) {
  return (
    <div className={cn("mx-auto w-full px-4 py-5 sm:px-6 md:px-8 md:py-8", width === "wide" ? "max-w-[1400px]" : "max-w-4xl")}>
      {children}
    </div>
  );
}
