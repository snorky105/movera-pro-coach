import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import { Link } from "react-router-dom";
import { ConfirmButton } from "@/components/ConfirmButton";
import { PageHeader } from "@/components/PageHeader";
import { Field } from "@/components/plans/PlanFields";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { AVATAR_ACCEPT, deleteAccount, exportMyData, removeAvatar, updateProfile, uploadAvatar } from "@/lib/account";
import { withdrawHealthConsent } from "@/lib/consent";
import { formatDate, toDay } from "@/lib/dates";
import { downloadBlob } from "@/lib/download";
import { unwrap } from "@/lib/query";
import { Page } from "@/components/Page";

const DELETE_WORD = "ELIMINA";
const onError = (e: Error) =>
  toast({ title: "Operazione non riuscita", description: e.message, variant: "destructive" });

export default function Account() {
  const { roles } = useAuth();
  return (
    <Page width="narrow">
      <PageHeader title="Il mio account" description="I tuoi dati personali, l'accesso e la privacy." />
      <div className="space-y-6">
        <ProfileSection />
        <AccessSection />
        {roles.includes("atleta") && <HealthConsentSection />}
        <DataSection />
        <DeleteSection />
      </div>
    </Page>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section aria-label={title}>
      <Card className="p-4 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display text-xl font-bold">{title}</h2>
          {description && <p className="text-sm text-muted-foreground mt-1 break-words">{description}</p>}
        </div>
        {children}
      </Card>
    </section>
  );
}

function ProfileSection() {
  const { user, fullName, avatarUrl, refreshAccount } = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(fullName ?? "");
  const saved = (title: string) => ({ onSuccess: () => toast({ title }), onError, onSettled: refreshAccount });

  const rename = useMutation({
    mutationFn: () => updateProfile(user!.id, { full_name: name.trim() }),
    ...saved("Nome aggiornato"),
  });
  const upload = useMutation({ mutationFn: (file: File) => uploadAvatar(user!.id, file), ...saved("Foto aggiornata") });
  const remove = useMutation({ mutationFn: () => removeAvatar(user!.id), ...saved("Foto rimossa") });
  const busy = upload.isPending || remove.isPending;

  return (
    <Section title="Profilo" description="Il nome lo vedono le persone con cui collabori.">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar className="h-20 w-20">
          {avatarUrl && <AvatarImage src={avatarUrl} alt="La tua foto" referrerPolicy="no-referrer" className="object-cover" />}
          <AvatarFallback className="bg-primary-soft text-primary text-xl font-medium">
            {(fullName || user?.email || "?").slice(0, 1).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="space-y-2">
          <input
            ref={input}
            type="file"
            accept={AVATAR_ACCEPT}
            className="hidden"
            aria-label="Scegli la foto del profilo"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // permette di riscegliere lo stesso file
              if (file) upload.mutate(file);
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" className="gap-1.5" disabled={busy} onClick={() => input.current?.click()}>
              <Camera className="h-4 w-4" /> {upload.isPending ? "Caricamento..." : "Cambia foto"}
            </Button>
            {avatarUrl && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => remove.mutate()}>Rimuovi</Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">JPG, PNG o WebP, massimo 2 MB. Chi ha il link può vederla.</p>
        </div>
      </div>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) rename.mutate();
        }}
      >
        <Field className="flex-1 min-w-52" label="Nome e cognome" autoComplete="name" maxLength={100} value={name} onChange={setName} />
        <Button type="submit" disabled={rename.isPending || !name.trim() || name.trim() === fullName}>Salva nome</Button>
      </form>
    </Section>
  );
}

function AccessSection() {
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const changeEmail = useMutation({
    mutationFn: async () =>
      unwrap(
        await supabase.auth.updateUser(
          { email: email.trim() },
          { emailRedirectTo: `${window.location.origin}/app/account` },
        ),
      ),
    onSuccess: () => {
      toast({
        title: "Conferma il nuovo indirizzo",
        description: "Apri il link che ti abbiamo inviato. Per sicurezza potrebbe servire la conferma anche dal vecchio indirizzo.",
      });
      setEmail("");
    },
    onError,
  });
  const changePassword = useMutation({
    mutationFn: async () =>
      unwrap(
        await supabase.auth.resetPasswordForEmail(user!.email!, {
          redirectTo: `${window.location.origin}/reset-password`,
        }),
      ),
    onSuccess: () => toast({ title: "Email inviata", description: "Apri il link ricevuto per scegliere la nuova password." }),
    onError,
  });

  return (
    <Section title="Accesso" description={`Entri con ${user?.email}.`}>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          changeEmail.mutate();
        }}
      >
        <Field
          className="flex-1 min-w-52"
          label="Nuova email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={setEmail}
        />
        <Button type="submit" disabled={changeEmail.isPending || !email.trim() || email.trim() === user?.email}>
          Cambia email
        </Button>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Per cambiare la password ti inviamo un link via email.</p>
        <Button variant="outline" disabled={changePassword.isPending} onClick={() => changePassword.mutate()}>
          Cambia password
        </Button>
      </div>
    </Section>
  );
}

function HealthConsentSection() {
  const { healthConsentAt, refreshAccount } = useAuth();
  const withdraw = useMutation({
    mutationFn: withdrawHealthConsent,
    onSuccess: () => toast({ title: "Consenso revocato", description: "I professionisti non vedono più i tuoi dati." }),
    onError,
    onSettled: refreshAccount,
  });
  return (
    <Section
      title="Consenso ai dati sanitari"
      description={
        healthConsentAt
          ? `Consenso dato il ${formatDate(healthConsentAt)}.`
          : "Non hai dato il consenso: l'area atleta è chiusa e i professionisti non vedono i tuoi dati."
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        {healthConsentAt ? (
          <ConfirmButton
            variant="outline"
            disabled={withdraw.isPending}
            title="Revocare il consenso?"
            description="L'area atleta si chiude e i professionisti smettono subito di vedere i tuoi dati. I dati già inseriti non vengono eliminati: puoi scaricarli o eliminare l'account da questa pagina."
            confirmLabel="Revoca consenso"
            onConfirm={() => withdraw.mutate()}
          >
            Revoca consenso
          </ConfirmButton>
        ) : (
          <Button asChild><Link to="/app/atleta">Leggi e scegli</Link></Button>
        )}
        <Button variant="ghost" asChild><Link to="/privacy">Leggi l'informativa</Link></Button>
      </div>
    </Section>
  );
}

function DataSection() {
  const { user } = useAuth();
  const download = useMutation({
    mutationFn: () => exportMyData(user!),
    onSuccess: (blob) => downloadBlob(blob, `movera-i-miei-dati-${toDay(new Date())}.json`),
    onError,
  });
  return (
    <Section
      title="I tuoi dati"
      description="Un file JSON con profilo, consensi, collaborazioni, check-in, misure, diario alimentare, schede, piani, agenda, notifiche, note scritte da te e attività. Le foto progressi non sono incluse: le trovi in Progressi e misure."
    >
      <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
        {download.isPending ? "Preparazione..." : "Scarica i miei dati"}
      </Button>
    </Section>
  );
}

function DeleteSection() {
  const { user, roles } = useAuth();
  const [word, setWord] = useState("");
  const remove = useMutation({
    mutationFn: () => deleteAccount(user!.id),
    onSuccess: async () => {
      // L'utente non esiste più: basta chiudere la sessione di questo browser.
      await supabase.auth.signOut({ scope: "local" });
      window.location.assign("/");
    },
    onError,
  });
  const isPro = roles.includes("coach") || roles.includes("nutrizionista");

  return (
    <Section title="Elimina account" description="Operazione definitiva: non si può annullare né recuperare i dati.">
      <ul className="list-disc pl-5 text-sm text-muted-foreground space-y-1">
        <li>Profilo, collaborazioni, inviti ed esercizi personali vengono eliminati.</li>
        {roles.includes("atleta") && (
          <li>Check-in, misure, foto, diario, anamnesi, schede, piani alimentari e appuntamenti vengono eliminati, anche per i tuoi professionisti.</li>
        )}
        {isPro && <li>Esci dalla vetrina e perdi l'accesso ai tuoi atleti, che conservano le schede e i piani ricevuti. Le tue note private e i tuoi modelli vengono eliminati. Un eventuale abbonamento si chiude subito, senza rimborso dei giorni restanti.</li>}
      </ul>
      <AlertDialog onOpenChange={() => setWord("")}>
        <AlertDialogTrigger asChild>
          <Button variant="destructive">Elimina il mio account</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminare l'account per sempre?</AlertDialogTitle>
            <AlertDialogDescription>
              Se vuoi conservarne una copia, scarica prima i tuoi dati. Per confermare scrivi {DELETE_WORD}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field label={`Scrivi ${DELETE_WORD}`} autoComplete="off" value={word} onChange={setWord} />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Annulla</AlertDialogCancel>
            <Button variant="destructive" disabled={word !== DELETE_WORD || remove.isPending} onClick={() => remove.mutate()}>
              {remove.isPending ? "Eliminazione..." : "Elimina per sempre"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
}
