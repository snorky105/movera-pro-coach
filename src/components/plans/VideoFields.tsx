import { Upload } from "lucide-react";
import { ExerciseVideo } from "@/components/ExerciseVideo";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { LINK_MAX, parseLink, uploadVideo, VIDEO_ACCEPT, VIDEO_LIMITS, type VideoForm } from "@/lib/exerciseVideo";

type Props = { name: string; value: VideoForm; onChange: (patch: Partial<VideoForm>) => void };

/** Link a un video e, per il coach, video dell'esecuzione caricato. */
export function VideoFields({ name, value: { videoUrl, videoPath, uploading }, onChange }: Props) {
  const { user, roles } = useAuth();
  const canUpload = !!user && roles.includes("coach");
  const link = parseLink(videoUrl);

  const upload = async (file: File | undefined) => {
    if (!file || !user) return;
    onChange({ uploading: true });
    try {
      onChange({ videoPath: await uploadVideo(user.id, file), uploading: false });
    } catch (e) {
      onChange({ uploading: false });
      toast({ title: "Video non caricato", description: (e as Error).message, variant: "destructive" });
    }
  };

  const present = [videoUrl.trim() && "link", videoPath && "file caricato"].filter(Boolean).join(" e ");
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted-foreground">
        Video: {uploading ? "caricamento..." : present || "nessuno"}
      </summary>
      <div className="mt-3 space-y-3">
        <Field
          label="Link al video"
          inputMode="url"
          placeholder="https://www.youtube.com/watch?v=..."
          maxLength={LINK_MAX}
          value={videoUrl}
          onChange={(next) => onChange({ videoUrl: next })}
          onBlur={() => link && onChange({ videoUrl: link })}
        />
        {canUpload && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                asChild
                variant="outline"
                size="sm"
                className={`gap-1.5 focus-within:ring-2 focus-within:ring-ring ${uploading ? "pointer-events-none opacity-50" : "cursor-pointer"}`}
              >
                <label>
                  <Upload className="h-4 w-4" /> {uploading ? "Caricamento..." : videoPath ? "Sostituisci video" : "Carica video"}
                  <input
                    type="file"
                    accept={VIDEO_ACCEPT}
                    className="sr-only"
                    disabled={uploading}
                    onChange={(e) => {
                      upload(e.target.files?.[0]);
                      e.target.value = ""; // lo stesso file si può riprovare
                    }}
                  />
                </label>
              </Button>
              {videoPath && !uploading && (
                <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ videoPath: null })}>Togli video</Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{VIDEO_LIMITS}</p>
          </div>
        )}
        <ExerciseVideo key={`${link}${videoPath}`} name={name || "esercizio"} video_url={link} video_path={videoPath} />
      </div>
    </details>
  );
}
