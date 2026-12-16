import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, Star, Video } from "lucide-react";
import { Link } from "react-router-dom";
import { ConfirmButton } from "@/components/ConfirmButton";
import { PageHeader } from "@/components/PageHeader";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { useSports } from "@/hooks/useSports";
import { toast } from "@/hooks/use-toast";
import {
  directoryKey,
  fetchDirectory,
  filterDirectory,
  filterOptions,
  isSponsored,
  requestProfessional,
  sortDirectory,
  typeOfRole,
  type DirectoryFilters,
  type ProfessionalProfile,
  type ProfessionalRole,
} from "@/lib/directory";
import { ROLE_LABELS } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { athleteTeamKey, fetchAthleteTeam } from "@/pages/AthleteTeam";

const NO_FILTERS: DirectoryFilters = { role: null, specialty: null, sport: null, online: false, city: null };
const ROLES: [ProfessionalRole | null, string][] = [[null, "Tutti"], ["coach", "Coach"], ["nutrizionista", "Nutrizionista"]];
// Le voci dinamiche hanno un prefisso: una città di nome "online" non si confonde col filtro.
const ANY = "any";
const ONLINE = "online";
const VALUE = "v:";

type TeamLink = Awaited<ReturnType<typeof fetchAthleteTeam>>[number];

/** Vetrina dei professionisti, aperta anche agli atleti che non ne hanno ancora uno. */
export default function Explore() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState(NO_FILTERS);
  const { nameOf } = useSports();
  const directory = useQuery({ queryKey: directoryKey, queryFn: fetchDirectory });
  const team = useQuery({
    queryKey: athleteTeamKey(user?.id),
    queryFn: () => fetchAthleteTeam(user!.id),
    enabled: !!user,
  });
  const request = useMutation({
    mutationFn: (p: ProfessionalProfile) => requestProfessional(p.user_id, typeOfRole(p.role_type)),
    onSuccess: (_d, p) =>
      toast({ title: "Richiesta inviata", description: `${p.display_name} la vedrà nella sua area. La trovi in Il mio Team & Inviti.` }),
    onError: (e) => toast({ title: "Richiesta non inviata", description: e.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: athleteTeamKey(user?.id) }),
  });

  const error = directory.error ?? team.error;
  const all = (directory.data ?? []).filter((p) => p.user_id !== user?.id);
  const shown = sortDirectory(filterDirectory(all, filters), filters.sport);
  // Solo gli sport di almeno un coach in vetrina.
  const sports = [...new Set(all.flatMap((p) => p.sports))].sort((a, b) => nameOf(a).localeCompare(nameOf(b), "it"));
  const set = (patch: Partial<DirectoryFilters>) => setFilters((f) => ({ ...f, ...patch }));

  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <PageHeader
        eyebrow="Vetrina"
        title="Trova Coach o Nutrizionista"
        description="Scegli un professionista e chiedigli di seguirti. Vedrà i tuoi dati solo se accetta."
      />
      {error ? (
        <p className="text-sm text-destructive">Errore caricamento: {error.message}</p>
      ) : directory.isPending || team.isPending ? (
        <Skeleton className="h-80" />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 mb-6">
            <div className="flex gap-1.5" role="group" aria-label="Ruolo">
              {ROLES.map(([role, label]) => (
                <Button
                  key={label}
                  size="sm"
                  variant={filters.role === role ? "default" : "outline"}
                  aria-pressed={filters.role === role}
                  // Gli sport li hanno solo i coach.
                  onClick={() => set({ role, ...(role === "nutrizionista" && { sport: null }) })}
                >
                  {label}
                </Button>
              ))}
            </div>
            {filters.role !== "nutrizionista" && (
              <Select value={filters.sport ?? ANY} onValueChange={(v) => set({ sport: v === ANY ? null : v })}>
                <SelectTrigger className="w-[200px] h-9" aria-label="Sport"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY}>Tutti gli sport</SelectItem>
                  {sports.map((s) => <SelectItem key={s} value={s}>{nameOf(s)}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            <Select
              value={filters.specialty ? VALUE + filters.specialty : ANY}
              onValueChange={(v) => set({ specialty: v === ANY ? null : v.slice(VALUE.length) })}
            >
              <SelectTrigger className="w-[230px] h-9" aria-label="Area di lavoro"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY}>Tutte le aree di lavoro</SelectItem>
                {filterOptions(all.flatMap((p) => p.specialties)).map((s) => (
                  <SelectItem key={s} value={VALUE + s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={filters.online ? ONLINE : filters.city ? VALUE + filters.city : ANY}
              onValueChange={(v) =>
                set({ online: v === ONLINE, city: v.startsWith(VALUE) ? v.slice(VALUE.length) : null })
              }
            >
              <SelectTrigger className="w-[200px] h-9" aria-label="Modalità"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY}>Online e in città</SelectItem>
                <SelectItem value={ONLINE}>Online</SelectItem>
                {filterOptions(all.map((p) => p.city)).map((c) => (
                  <SelectItem key={c} value={VALUE + c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {shown.length === 0 ? (
            <Card className="p-10 text-center border-border/60 text-muted-foreground">
              {all.length === 0 ? (
                "Non c'è ancora nessun professionista in vetrina."
              ) : (
                <>
                  <p className="mb-4">Nessun professionista corrisponde ai filtri.</p>
                  <Button variant="outline" onClick={() => setFilters(NO_FILTERS)}>Azzera filtri</Button>
                </>
              )}
            </Card>
          ) : (
            <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5" aria-label="Professionisti">
              {shown.map((p) => (
                <ProfessionalCard
                  key={p.id}
                  profile={p}
                  link={team.data.find(
                    (a) => a.professional_id === p.user_id && a.assignment_type === typeOfRole(p.role_type),
                  )}
                  busy={request.isPending}
                  onRequest={() => request.mutate(p)}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function ProfessionalCard({ profile: p, link, busy, onRequest }: {
  profile: ProfessionalProfile;
  link?: TeamLink;
  busy: boolean;
  onRequest: () => void;
}) {
  const sponsored = isSponsored(p);
  const { nameOf } = useSports();
  const isExpert = (sport: string) => p.specialized_sports.includes(sport);
  return (
    <li className="min-w-0" aria-label={p.display_name}>
      <Card className={cn("h-full p-5 flex flex-col gap-4 border-border/60", sponsored && "border-primary/50")}>
        <div className="flex items-start gap-4">
          <Avatar className="h-14 w-14">
            {p.avatar_url && <AvatarImage src={p.avatar_url} alt="" referrerPolicy="no-referrer" className="object-cover" />}
            <AvatarFallback className="bg-primary-soft text-primary font-medium">
              {p.display_name.trim().slice(0, 1).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold break-words">{p.display_name}</h2>
            <p className="text-sm text-muted-foreground">{ROLE_LABELS[p.role_type]}</p>
            {sponsored && (
              <Badge className="mt-2 gap-1"><Star className="h-3 w-3" /> In evidenza / Sponsorizzato</Badge>
            )}
          </div>
        </div>
        {p.headline && <p className="text-sm font-medium break-words">{p.headline}</p>}
        {p.bio && (
          <details className="text-sm text-muted-foreground">
            <summary className="cursor-pointer text-foreground">Presentazione</summary>
            <p className="mt-2 whitespace-pre-line break-words">{p.bio}</p>
          </details>
        )}
        {p.sports.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Sport">
            {[...p.sports].sort((a, b) => Number(isExpert(b)) - Number(isExpert(a))).map((s) => (
              <li key={s}>
                <Badge variant="secondary" className="gap-1">
                  {isExpert(s) && <Star className="h-3 w-3 text-primary" />}
                  {nameOf(s)}
                  {isExpert(s) && <span className="font-normal text-muted-foreground">specializzato</span>}
                </Badge>
              </li>
            ))}
          </ul>
        )}
        {p.specialties.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Aree di lavoro">
            {p.specialties.map((s) => <li key={s}><Badge variant="outline">{s}</Badge></li>)}
          </ul>
        )}
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {p.works_online && <span className="inline-flex items-center gap-1.5"><Video className="h-4 w-4" /> Online</span>}
          {p.city && <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" /> {p.city}</span>}
        </p>
        <div className="mt-auto pt-1">
          {!link ? (
            <ConfirmButton
              className="w-full"
              disabled={busy}
              title={`Chiedere a ${p.display_name} di seguirti?`}
              description="Vedrà subito il tuo nome. Se accetta, vedrà anche i check-in e le misure che condividi, le foto progressi, le serie registrate, il diario alimentare, le schede e i piani. Puoi sospendere o chiudere in ogni momento da Il mio Team & Inviti."
              confirmLabel="Invia richiesta"
              onConfirm={onRequest}
            >
              Richiedi collaborazione
            </ConfirmButton>
          ) : link.status === "pending" && link.initiated_by === "athlete" ? (
            <Button className="w-full" variant="outline" disabled>Richiesta inviata</Button>
          ) : (
            <Button className="w-full" variant="outline" asChild>
              <Link to="/app/atleta/team">{link.status === "pending" ? "Ti ha invitato: rispondi" : "Nel tuo team"}</Link>
            </Button>
          )}
        </div>
      </Card>
    </li>
  );
}
