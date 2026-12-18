import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { callBilling, fetchBilling } from "@/lib/billing";
import { unwrap } from "@/lib/query";

const AVATARS = "avatars";
const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const AVATAR_ACCEPT = AVATAR_TYPES.join(",");

export function avatarError(file: { type: string; size: number }): string | null {
  if (!AVATAR_TYPES.includes(file.type)) return "Formato non supportato: usa JPG, PNG o WebP.";
  if (file.size > 2 * 1024 * 1024) return "La foto supera i 2 MB.";
  return null;
}

export async function updateProfile(userId: string, values: { full_name?: string; avatar_url?: string | null }) {
  const rows = unwrap(await supabase.from("profiles").update(values).eq("id", userId).select("id"));
  if (!rows.length) throw new Error("Profilo non modificabile.");
}

/**
 * Il percorso è sempre lo stesso: cambiando foto si aggiorna anche dove il link è già
 * stato copiato (Profilo Vetrina). `v` serve a non mostrare la versione in cache.
 */
export async function uploadAvatar(userId: string, file: File) {
  const problem = avatarError(file);
  if (problem) throw new Error(problem);
  const path = `${userId}/avatar`;
  unwrap(await supabase.storage.from(AVATARS).upload(path, file, { contentType: file.type, upsert: true }));
  const { data } = supabase.storage.from(AVATARS).getPublicUrl(path);
  await updateProfile(userId, { avatar_url: `${data.publicUrl}?v=${Date.now()}` });
}

export async function removeAvatar(userId: string) {
  unwrap(await supabase.storage.from(AVATARS).remove([`${userId}/avatar`]));
  await updateProfile(userId, { avatar_url: null });
}

/** Copia in JSON di tutto ciò che l'utente può leggere su di sé. */
export async function exportMyData(user: User): Promise<Blob> {
  const data = unwrap(await supabase.rpc("export_my_data")) as Record<string, unknown>;
  const account = { id: user.id, email: user.email, created_at: user.created_at };
  return new Blob([JSON.stringify({ exported_at: new Date().toISOString(), account, ...data }, null, 2)], {
    type: "application/json",
  });
}

async function emptyFolder(bucket: string, folder: string) {
  for (;;) {
    const files = unwrap(await supabase.storage.from(bucket).list(folder, { limit: 100 })) ?? [];
    if (!files.length) return;
    const removed = unwrap(await supabase.storage.from(bucket).remove(files.map((f) => `${folder}/${f.name}`)));
    // Senza questo controllo un file non eliminabile farebbe girare il ciclo all'infinito.
    if (!removed?.length) throw new Error("Alcuni file non sono stati eliminati. Riprova.");
  }
}

/** Irreversibile. Prima i file: dopo la cancellazione dell'utente nessuno potrebbe più eliminarli. */
export async function deleteAccount(userId: string) {
  // Per primo: senza account non si potrebbe più disdire.
  if ((await fetchBilling()).subscription) await callBilling("cancel");
  await emptyFolder("progress-photos", userId);
  await emptyFolder(AVATARS, userId);
  await emptyFolder("exercise-videos", userId);
  unwrap(await supabase.rpc("delete_my_account"));
}
