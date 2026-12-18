import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/query";

const BUCKET = "exercise-videos";
const SIGNED_URL_SECONDS = 3600;
const EXTENSIONS: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };
const MAX_MB = 50;
export const VIDEO_ACCEPT = Object.keys(EXTENSIONS).join(",");
export const VIDEO_LIMITS = `MP4, WebM o MOV, fino a ${MAX_MB} MB. MP4 si apre su tutti i telefoni.`;
export const LINK_MAX = 500;

/** Video dell'esecuzione mentre si scrive: un link, un file caricato o entrambi. */
export type VideoForm = { videoUrl: string; videoPath: string | null; uploading?: boolean };
export const NO_VIDEO: VideoForm = { videoUrl: "", videoPath: null, uploading: false };
export type VideoRow = { video_url?: string | null; video_path?: string | null };

export const videoForm = (row: VideoRow): VideoForm => ({ videoUrl: row.video_url ?? "", videoPath: row.video_path ?? null });

/** "youtu.be/..." diventa un link completo. null se non è un indirizzo web. */
export function parseLink(text: string): string | null {
  const t = text.trim();
  if (!t || /\s/.test(t)) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
    return /^https?:$/.test(url.protocol) && url.hostname.includes(".") && url.href.length <= LINK_MAX ? url.href : null;
  } catch {
    return null;
  }
}

export function videoError(label: string, v: VideoForm): string | null {
  if (v.uploading) return `${label}: attendi la fine del caricamento del video.`;
  if (v.videoUrl.trim() && !parseLink(v.videoUrl)) return `${label}: il link al video non è valido.`;
  return null;
}

export const videoPayload = (v: VideoForm) => ({ video_url: parseLink(v.videoUrl), video_path: v.videoPath });

/** Codice del video di YouTube: guarda, breve, Shorts, dirette e incorporati. */
export function youtubeId(link: string): string | null {
  const href = parseLink(link);
  if (!href) return null;
  const { hostname, pathname, searchParams } = new URL(href);
  const host = hostname.replace(/^(www|m|music)\./, "");
  const [, first, second] = pathname.split("/");
  let id: string | null | undefined = null;
  if (host === "youtu.be") id = first;
  else if (host === "youtube.com" || host === "youtube-nocookie.com")
    id = first === "watch" ? searchParams.get("v") : ["shorts", "embed", "live"].includes(first) ? second : null;
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

export function videoFileError(file: { type: string; size: number }): string | null {
  if (!EXTENSIONS[file.type]) return "Formato non supportato: usa MP4, WebM o MOV.";
  if (file.size > MAX_MB * 1024 * 1024) return `Il video supera i ${MAX_MB} MB: accorcialo o abbassa la qualità.`;
  return null;
}

/** Toglie i propri video che nessuna scheda, modello o esercizio usa più. */
async function removeUnused() {
  const paths = unwrap(await supabase.rpc("unused_exercise_videos"));
  if (Array.isArray(paths) && paths.length) await supabase.storage.from(BUCKET).remove(paths);
}

export async function uploadVideo(userId: string, file: File): Promise<string> {
  const problem = videoFileError(file);
  if (problem) throw new Error(problem);
  await removeUnused().catch(() => {}); // solo pulizia: non deve impedire il caricamento
  const path = `${userId}/${crypto.randomUUID()}.${EXTENSIONS[file.type]}`;
  unwrap(await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type }));
  return path;
}

/** Il bucket è privato: il video si apre con un URL firmato a scadenza. */
export async function videoFileUrl(path: string): Promise<string> {
  return unwrap(await supabase.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS)).signedUrl;
}
