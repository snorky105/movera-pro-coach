import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AthleteRequests } from "@/components/AthleteRequests";
import { PageHeader } from "@/components/PageHeader";
import { SportsPicker } from "@/components/SportsPicker";
import { Field } from "@/components/plans/PlanFields";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/dates";
import {
  directoryKey,
  fetchOwnProfile,
  isSponsored,
  ownProfileKey,
  parseSpecialties,
  typeOfRole,
  type ProfessionalProfile,
  type ProfessionalRole,
} from "@/lib/directory";
import { unwrap } from "@/lib/query";
import { ROLE_LABELS } from "@/lib/roles";

const SUGGESTIONS: Record<ProfessionalRole, string[]> = {
  coach: ["Forza", "Ipertrofia", "Dimagrimento", "Preparazione atletica", "Mobilità"],
  nutrizionista: ["Dimagrimento", "Ricomposizione corporea", "Nutrizione sportiva", "Alimentazione vegetale"],
};

/** Profilo Vetrina del professionista, uno per ruolo, e richieste ricevute dagli atleti. */
export default function Showcase() {
  const { user, fullName, activeRole } = useAuth();
  const role: ProfessionalRole = activeRole === "nutrizionista" ? "nutrizionista" : "coach";
  const { data, isPending, error } = useQuery({
    queryKey: ownProfileKey(user?.id, role),
    queryFn: () => fetchOwnProfile(user!.id, role),
    enabled: !!user,
  });

  return (
    <div className="p-6 md:p-10 max-w-4xl mx-auto">
      <PageHeader
        eyebrow="Vetrina"
        title="Profilo Vetrina"
        description={`Come ti vedono gli atleti che cercano un ${ROLE_LABELS[role].toLowerCase()}.`}
      />
      <div className="space-y-8">
        <AthleteRequests type={typeOfRole(role)} />
        {error ? (
          <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>
        ) : isPending || !user ? (
          <Skeleton className="h-96" />
        ) : (
          <ShowcaseForm key={role} userId={user.id} role={role} profile={data} defaultName={fullName ?? ""} />
        )}
      </div>
    </div>
  );
}

function ShowcaseForm({ userId, role, profile, defaultName }: {
  userId: string;
  role: ProfessionalRole;
  profile: ProfessionalProfile | null;
  defaultName: string;
}) {
  const queryClient = useQueryClient();
  const { avatarUrl } = useAuth();
  const [form, setForm] = useState({
    display_name: profile?.display_name ?? defaultName,
    avatar_url: profile?.avatar_url ?? "",
    headline: profile?.headline ?? "",
    bio: profile?.bio ?? "",
    specialties: profile?.specialties.join(", ") ?? "",
    sports: profile?.sports ?? [],
    specialized_sports: profile?.specialized_sports ?? [],
    city: profile?.city ?? "",
    works_online: profile?.works_online ?? true,
    is_listed: profile?.is_listed ?? false,
  });
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const specialties = parseSpecialties(form.specialties);

  const save = useMutation({
    mutationFn: async () => {
      const values = {
        display_name: form.display_name.trim(),
        avatar_url: form.avatar_url.trim() || null,
        headline: form.headline.trim() || null,
        bio: form.bio.trim() || null,
        specialties,
        // Gli sport riguardano solo il coach: il database li rifiuta per gli altri ruoli.
        ...(role === "coach" && { sports: form.sports, specialized_sports: form.specialized_sports }),
        city: form.city.trim() || null,
        works_online: form.works_online,
        is_listed: form.is_listed,
      };
      const table = supabase.from("professional_profiles");
      const rows = unwrap(
        profile
          ? await table.update(values).eq("id", profile.id).select("id")
          : await table.insert({ ...values, user_id: userId, role_type: role }).select("id"),
      );
      if (!rows.length) throw new Error("Profilo non modificabile.");
    },
    onSuccess: () =>
      toast({
        title: "Profilo salvato",
        description: form.is_listed ? "Sei in vetrina." : "Il profilo non è visibile agli atleti.",
      }),
    onError: (e) => toast({ title: "Profilo non salvato", description: e.message, variant: "destructive" }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ownProfileKey(userId, role) });
      queryClient.invalidateQueries({ queryKey: directoryKey });
    },
  });

  // Stessi limiti dei vincoli CHECK della tabella.
  const avatar = form.avatar_url.trim();
  const problem = !form.display_name.trim()
    ? "Inserisci il nome da mostrare."
    : avatar && !/^https:\/\/\S+$/.test(avatar)
      ? "Il link della foto deve iniziare con https://"
      : specialties.length > 10
        ? "Puoi indicare al massimo 10 aree di lavoro."
        : form.sports.length > 20
          ? "Puoi indicare al massimo 20 sport."
        : form.is_listed && !form.works_online && !form.city.trim()
          ? "Per apparire in vetrina indica una città o attiva il lavoro online."
          : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) toast({ title: "Controlla i dati", description: problem, variant: "destructive" });
    else save.mutate();
  };

  return (
    <Card className="p-6 border-border/60">
      <form onSubmit={submit} noValidate className="space-y-5">
        {profile && isSponsored(profile) && (
          <p className="text-sm rounded-lg bg-primary-soft text-primary px-4 py-3">
            Profilo sponsorizzato fino al {formatDate(profile.sponsored_until!)}
            {profile.is_listed ? "." : ": attiva la vetrina per comparire in evidenza."}
          </p>
        )}
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Nome mostrato" value={form.display_name} maxLength={80} onChange={(v) => set({ display_name: v })} />
          <Field label="Città" value={form.city} maxLength={80} onChange={(v) => set({ city: v })} />
          <Field
            className="sm:col-span-2"
            label="Titolo breve"
            placeholder="Es. Forza e ipertrofia per chi ha poco tempo"
            value={form.headline}
            maxLength={120}
            onChange={(v) => set({ headline: v })}
          />
          <Field
            className="sm:col-span-2"
            label="Link della foto (https, facoltativo)"
            type="url"
            value={form.avatar_url}
            maxLength={500}
            onChange={(v) => set({ avatar_url: v })}
          />
          {avatarUrl?.startsWith("https://") && avatarUrl !== form.avatar_url && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="justify-self-start"
              onClick={() => set({ avatar_url: avatarUrl })}
            >
              Usa la foto del mio account
            </Button>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="showcase-bio" className="text-xs">Bio</Label>
          <Textarea
            id="showcase-bio"
            rows={5}
            maxLength={2000}
            value={form.bio}
            onChange={(e) => set({ bio: e.target.value })}
          />
        </div>
        {role === "coach" && <SportsPicker value={form} onChange={set} />}
        <div className="space-y-2">
          <Field
            label="Aree di lavoro, separate da virgola"
            value={form.specialties}
            maxLength={450}
            onChange={(v) => set({ specialties: v })}
          />
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTIONS[role]
              .filter((s) => parseSpecialties([...specialties, s].join()).length > specialties.length)
              .map((s) => (
                <Button
                  key={s}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  aria-label={`Aggiungi ${s}`}
                  onClick={() => set({ specialties: [...specialties, s].join(", ") })}
                >
                  + {s}
                </Button>
              ))}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Switch id="showcase-online" checked={form.works_online} onCheckedChange={(v) => set({ works_online: v })} />
          <Label htmlFor="showcase-online" className="font-normal">Lavoro anche online</Label>
        </div>
        <div className="flex items-center gap-3">
          <Switch id="showcase-listed" checked={form.is_listed} onCheckedChange={(v) => set({ is_listed: v })} />
          <Label htmlFor="showcase-listed" className="font-normal">
            Mostra il mio profilo in vetrina a tutti gli utenti registrati
          </Label>
        </div>
        <div className="flex justify-end">
          <Button type="submit" disabled={save.isPending}>{save.isPending ? "Salvataggio..." : "Salva profilo"}</Button>
        </div>
      </form>
    </Card>
  );
}
