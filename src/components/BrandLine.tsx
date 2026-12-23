import { useEffect } from "react";
import { menuBrand, useMyBrands } from "@/hooks/useMyBrands";
import type { AssignmentType } from "@/lib/assignments";
import { brandTheme, logoUrl } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** Logo e nome di un professionista. Il logo sta su bianco: può essere di qualsiasi colore. */
export function BrandMark({ name, logo, className }: { name: string | null; logo: string | null; className?: string }) {
  if (!name && !logo) return null;
  return (
    <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
      {logo && <img src={logo} alt={name ? "" : "Logo del professionista"} className="h-9 max-w-28 shrink-0 rounded-md bg-white object-contain p-1" />}
      {name && <span className="min-w-0 break-words font-display font-bold leading-tight">{name}</span>}
    </span>
  );
}

/** In cima alle pagine dell'atleta: chi ha scritto quello che sta guardando. */
export function BrandLine({ type }: { type: AssignmentType }) {
  const brands = useMyBrands();
  const brand = brands[type];
  if (!brand) return null;
  // Su computer il menu è sempre aperto: lo stesso marchio non si ripete.
  return <BrandMark className={cn("mb-4", brand === menuBrand(brands) && "md:hidden")} name={brand.name} logo={brand.logo_path && logoUrl(brand.logo_path)} />;
}

/** L'app dell'atleta nel colore del coach, o del nutrizionista se è il solo ad averne uno. */
export function useBrandTheme(enabled: boolean) {
  const { coaching, nutrition } = useMyBrands(enabled);
  const color = coaching?.color ?? nutrition?.color;
  useEffect(() => {
    if (!color) return;
    // Sul documento intero: menu e finestre stanno fuori dall'albero della pagina.
    const { style } = document.documentElement;
    const theme = Object.entries(brandTheme(color));
    theme.forEach(([k, v]) => style.setProperty(k, v));
    return () => theme.forEach(([k]) => style.removeProperty(k));
  }, [color]);
}
