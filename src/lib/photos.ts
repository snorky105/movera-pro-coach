import { supabase } from "@/integrations/supabase/client";
import { toDay } from "@/lib/dates";
import { unwrap } from "@/lib/query";

const BUCKET = "progress-photos";
export const SIGNED_URL_SECONDS = 3600;
const PAGE = 60;

// HEIC escluso di proposito: il bucket lo accetta ma quasi nessun browser lo mostra.
const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const PHOTO_ACCEPT = Object.keys(EXTENSIONS).join(",");
const MAX_BYTES = 10 * 1024 * 1024;

export function photoError(file: { type: string; size: number }): string | null {
  if (!EXTENSIONS[file.type]) return "Formato non supportato: usa JPG, PNG o WebP.";
  if (file.size > MAX_BYTES) return "La foto supera i 10 MB.";
  return null;
}

/** Il bucket è privato: ogni foto si apre solo con un URL firmato a scadenza. */
export async function fetchPhotos(athleteId: string) {
  const files = unwrap(
    await supabase.storage
      .from(BUCKET)
      .list(athleteId, { limit: PAGE, sortBy: { column: "created_at", order: "desc" } }),
  );
  const photos = await Promise.all(
    files
      .filter((f) => f.id) // le sottocartelle non hanno id
      .map(async (f) => {
        const path = `${athleteId}/${f.name}`;
        const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
        return { path, url: data?.signedUrl ?? null, createdAt: f.created_at };
      }),
  );
  return photos;
}

export async function uploadPhoto(athleteId: string, file: File) {
  const problem = photoError(file);
  if (problem) throw new Error(problem);
  // Nome generato: quello originale può contenere dati personali o caratteri non validi.
  const path = `${athleteId}/${toDay(new Date())}_${crypto.randomUUID()}.${EXTENSIONS[file.type]}`;
  unwrap(await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type }));
}

export async function deletePhoto(path: string) {
  const removed = unwrap(await supabase.storage.from(BUCKET).remove([path]));
  if (!removed?.length) throw new Error("Foto non trovata o non eliminabile.");
}
