import { useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/dates";
import { deletePhoto, fetchPhotos, PHOTO_ACCEPT, SIGNED_URL_SECONDS, uploadPhoto } from "@/lib/photos";

/** `editable` solo per l'atleta proprietario; i professionisti attivi possono solo guardare. */
export function ProgressPhotos({ athleteId, editable = false }: { athleteId: string; editable?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const queryKey = ["photos", athleteId];
  const renewAfter = (SIGNED_URL_SECONDS - 300) * 1000; // prima che scadano gli URL firmati
  const { data, isPending, error } = useQuery({
    queryKey,
    queryFn: () => fetchPhotos(athleteId),
    staleTime: renewAfter,
    refetchInterval: renewAfter,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey });
  const onError = (e: Error) =>
    toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" });

  const upload = useMutation({
    mutationFn: (file: File) => uploadPhoto(athleteId, file),
    onSuccess: () => toast({ title: "Foto caricata" }),
    onError,
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: deletePhoto,
    onSuccess: () => toast({ title: "Foto eliminata" }),
    onError,
    onSettled: refresh,
  });

  return (
    <Card className="p-6 shadow-soft border-border/60">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="font-display text-xl font-semibold">Foto progressi</h2>
          {editable && (
            <p className="text-sm text-muted-foreground mt-0.5">
              Visibili solo a te e ai professionisti attivi del tuo team.
            </p>
          )}
        </div>
        {editable && (
          <>
            <input
              ref={input}
              type="file"
              accept={PHOTO_ACCEPT}
              className="hidden"
              aria-label="Scegli una foto"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = ""; // permette di riscegliere lo stesso file
                if (file) upload.mutate(file);
              }}
            />
            <Button variant="outline" className="gap-2" disabled={upload.isPending} onClick={() => input.current?.click()}>
              <Camera className="h-4 w-4" /> {upload.isPending ? "Caricamento..." : "Carica foto"}
            </Button>
          </>
        )}
      </div>
      {error ? (
        <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>
      ) : isPending ? (
        <Skeleton className="h-40" />
      ) : data.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Nessuna foto caricata.</p>
      ) : (
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {data.map((p) => (
            <li key={p.path}>
              {p.url ? (
                <a href={p.url} target="_blank" rel="noreferrer">
                  <img
                    src={p.url}
                    alt={`Foto progressi del ${formatDate(p.createdAt)}`}
                    loading="lazy"
                    className="aspect-[3/4] w-full rounded-xl object-cover border border-border/60"
                  />
                </a>
              ) : (
                <div className="aspect-[3/4] rounded-xl bg-muted flex items-center justify-center p-3 text-center text-xs text-muted-foreground">
                  Foto non disponibile
                </div>
              )}
              <div className="flex items-center justify-between mt-1.5">
                <span className="text-xs text-muted-foreground">{formatDate(p.createdAt)}</span>
                {editable && (
                  <ConfirmButton
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    aria-label={`Elimina foto del ${formatDate(p.createdAt)}`}
                    disabled={remove.isPending}
                    title="Eliminare la foto?"
                    description="La foto verrà eliminata definitivamente."
                    confirmLabel="Elimina"
                    onConfirm={() => remove.mutate(p.path)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </ConfirmButton>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
