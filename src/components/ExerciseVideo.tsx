import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Play, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { parseLink, videoFileUrl, youtubeId, type VideoRow } from "@/lib/exerciseVideo";

const FRAME = "mt-2 w-full max-w-xl rounded-md bg-black";

function FilePlayer({ path, name }: { path: string; name: string }) {
  const { data: url, isError } = useQuery({
    queryKey: ["exercise-video", path],
    queryFn: () => videoFileUrl(path),
    staleTime: 30 * 60 * 1000, // il link firmato dura un'ora
  });
  const [broken, setBroken] = useState(false);
  if (isError || broken)
    return <p role="alert" className="mt-2 text-sm text-destructive">Video non disponibile o non leggibile da questo dispositivo.</p>;
  if (!url) return <p className="mt-2 text-sm text-muted-foreground">Caricamento del video...</p>;
  return (
    <video
      controls
      playsInline
      preload="metadata"
      src={url}
      aria-label={`Esecuzione: ${name}`}
      className={`${FRAME} max-h-[70vh]`}
      onError={() => setBroken(true)}
    />
  );
}

/** Video dell'esecuzione. YouTube si contatta solo quando si apre il video. */
export function ExerciseVideo({ name, video_url, video_path }: VideoRow & { name: string }) {
  const [open, setOpen] = useState<"link" | "file" | null>(null);
  const link = video_url ? parseLink(video_url) : null;
  const youtube = link && youtubeId(link);
  if (!link && !video_path) return null;
  const toggle = (what: "link" | "file", label: string) => {
    const shown = open === what;
    const text = shown ? "Chiudi video" : label;
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-1.5"
        aria-expanded={shown}
        aria-label={`${text}, ${name}`}
        onClick={() => setOpen(shown ? null : what)}
      >
        {shown ? <X className="h-4 w-4" /> : <Play className="h-4 w-4" />} {text}
      </Button>
    );
  };
  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-2">
        {video_path && toggle("file", "Guarda l'esecuzione")}
        {youtube && toggle("link", video_path ? "Guarda su YouTube" : "Guarda l'esecuzione")}
        {link && !youtube && (
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <a href={link} target="_blank" rel="noopener noreferrer" aria-label={`Apri il link, ${name}`}>
              <ExternalLink className="h-4 w-4" /> {new URL(link).hostname.replace(/^www\./, "")}
            </a>
          </Button>
        )}
      </div>
      {open === "file" && video_path && <FilePlayer path={video_path} name={name} />}
      {open === "link" && youtube && (
        <iframe
          title={`Esecuzione: ${name}`}
          src={`https://www.youtube-nocookie.com/embed/${youtube}?rel=0&playsinline=1`}
          className={`${FRAME} aspect-video`}
          allow="encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
        />
      )}
    </div>
  );
}
