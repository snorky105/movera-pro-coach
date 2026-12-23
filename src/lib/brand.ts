import { supabase } from "@/integrations/supabase/client";
import { avatarError } from "@/lib/account";
import { unwrap } from "@/lib/query";

export type Brand = { user_id: string; name: string | null; color: string | null; logo_path: string | null };

const BUCKET = "avatars";
/** Il verde di Movera, quando il professionista non sceglie un colore. */
export const MOVERA_COLOR = "#0b5b4a";
export const brandsKey = (userId?: string) => ["brands", userId];

/** I marchi leggibili: il proprio e quelli dei professionisti che seguono chi guarda. */
export async function fetchBrands(): Promise<Brand[]> {
  return unwrap(await supabase.from("professional_brands").select("user_id, name, color, logo_path"));
}

export async function saveBrand(userId: string, values: Partial<Omit<Brand, "user_id">>) {
  unwrap(await supabase.from("professional_brands").upsert({ user_id: userId, ...values }));
}

export const logoUrl = (path: string) => supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

/** Ogni logo ha un percorso nuovo: così nessuno continua a vedere quello vecchio in cache. */
export async function uploadLogo(userId: string, file: File, previous: string | null) {
  const problem = avatarError(file)?.replace("La foto", "Il logo");
  if (problem) throw new Error(problem);
  const path = `${userId}/logo-${Date.now()}`;
  unwrap(await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type }));
  await saveBrand(userId, { logo_path: path });
  if (previous) await supabase.storage.from(BUCKET).remove([previous]);
}

export async function removeLogo(userId: string, path: string) {
  await saveBrand(userId, { logo_path: null });
  await supabase.storage.from(BUCKET).remove([path]);
}

/* ---------- Colore ---------- */

export type Rgb = [number, number, number];
export const toRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;

/** Contrasto WCAG con il bianco. */
export function contrastOnWhite(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

/** Lo stesso colore, scurito finché il testo bianco sopra si legge bene. */
export function readable(hex: string, contrast = 5.5): Rgb {
  const rgb = toRgb(hex);
  for (let k = 1; k > 0; k -= 0.02) {
    const darker = rgb.map((v) => Math.round(v * k)) as Rgb;
    if (contrastOnWhite(darker) >= contrast) return darker;
  }
  return [0, 0, 0];
}

function toHsl([r, g, b]: Rgb): [number, number, number] {
  const [x, y, z] = [r / 255, g / 255, b / 255];
  const max = Math.max(x, y, z);
  const min = Math.min(x, y, z);
  const d = max - min;
  const l = (max + min) / 2;
  if (!d) return [0, 0, l * 100];
  const h = max === x ? ((y - z) / d + 6) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4;
  return [h * 60, (d / (1 - Math.abs(2 * l - 1))) * 100, l * 100];
}
const css = (h: number, s: number, l: number) => `${Math.round(h)} ${Math.round(s)}% ${Math.round(l * 10) / 10}%`;

/** Le variabili di index.css da cambiare per l'app nel colore del professionista. */
export function brandTheme(hex: string): Record<string, string> {
  const [h, s, l] = toHsl(readable(hex));
  // Nella barra laterale c'è testo piccolo e semitrasparente: serve più contrasto.
  const [sh, ss, sl] = toHsl(readable(hex, 8));
  const soft = css(h, Math.min(s, 40), 92);
  return {
    "--primary": css(h, s, l),
    "--ring": css(h, s, l),
    "--chart-1": css(h, s, l),
    "--primary-soft": soft,
    "--accent": soft,
    "--sidebar-background": css(sh, ss, sl),
    "--sidebar-accent": css(sh, ss, sl * 0.75),
    "--sidebar-border": css(sh, Math.min(ss, 40), sl + 14),
  };
}

/* ---------- PDF ---------- */

export type PdfBrand = { name: string | null; color: Rgb | null; logo: { data: string; ratio: number } | null };

/** jsPDF non legge i WebP: il logo passa sempre da un canvas e diventa PNG. */
async function logoImage(path: string): Promise<PdfBrand["logo"]> {
  const res = await fetch(logoUrl(path));
  if (!res.ok) throw new Error(`Logo non scaricato (${res.status})`);
  const bitmap = await createImageBitmap(await res.blob());
  const scale = Math.min(1, 600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return { data: canvas.toDataURL("image/png"), ratio: canvas.width / canvas.height };
}

/** Il marchio per i PDF, o null se non c'è. Un logo che non si scarica non blocca l'esportazione. */
export async function pdfBrand(userId?: string): Promise<PdfBrand | null> {
  if (!userId) return null;
  try {
    const own = (await fetchBrands()).find((b) => b.user_id === userId);
    if (!own || !(own.name || own.color || own.logo_path)) return null;
    const logo = own.logo_path
      ? await logoImage(own.logo_path).catch((e) => (console.error(e), null))
      : null;
    return { name: own.name, color: own.color ? readable(own.color) : null, logo };
  } catch (e) {
    console.error(e);
    return null;
  }
}
