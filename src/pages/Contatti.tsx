import { useState } from "react";
import { z } from "zod";
import { Mail, MapPin, MessageCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { reportError } from "@/lib/reportError";

const contactSchema = z.object({
  name: z
    .string()
    .trim()
    .nonempty({ message: "Il nome è obbligatorio" })
    .max(100, { message: "Massimo 100 caratteri" }),
  email: z
    .string()
    .trim()
    .email({ message: "Email non valida" })
    .max(255, { message: "Massimo 255 caratteri" }),
  subject: z
    .string()
    .trim()
    .nonempty({ message: "L'oggetto è obbligatorio" })
    .max(150, { message: "Massimo 150 caratteri" }),
  message: z
    .string()
    .trim()
    .nonempty({ message: "Il messaggio è obbligatorio" })
    .max(1000, { message: "Massimo 1000 caratteri" }),
});

type ContactErrors = Partial<Record<keyof z.infer<typeof contactSchema>, string>>;

export default function Contatti() {
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "" });
  const [errors, setErrors] = useState<ContactErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const [website, setWebsite] = useState(""); // trappola per i bot, invisibile

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = contactSchema.safeParse(form);

    if (!result.success) {
      const fieldErrors: ContactErrors = {};
      result.error.issues.forEach((issue) => {
        const key = issue.path[0] as keyof ContactErrors;
        if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
      });
      setErrors(fieldErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    const { name, email, subject, message } = result.data;
    const { error } = await supabase.rpc("submit_contact_message", {
      _name: name, _email: email, _subject: subject, _message: message, _website: website,
    });
    setSubmitting(false);
    if (error) {
      // P0001 sono i limiti di invio, con un testo già scritto per l'utente.
      if (error.code !== "P0001") reportError("mutation", error);
      toast({
        variant: "destructive",
        title: "Messaggio non inviato",
        description: error.code === "P0001" ? error.message : "Riprova, oppure scrivici a hello@fitnessbymovera.com.",
      });
      return;
    }
    setForm({ name: "", email: "", subject: "", message: "" });
    toast({ title: "Messaggio inviato", description: "Ti risponderemo entro 24 ore lavorative." });
  };

  return (
    <article className="space-y-12">
      <header className="space-y-3">
        <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight">
          Parliamo del tuo studio.
        </h1>
        <p className="text-muted-foreground max-w-xl">
          Hai domande su Movera, vuoi una demo o cerchi supporto? Scrivici, rispondiamo
          entro 24 ore lavorative.
        </p>
      </header>

      <div className="grid md:grid-cols-3 gap-4">
        {[
          { icon: Mail, label: "Email", value: "hello@fitnessbymovera.com", href: "mailto:hello@fitnessbymovera.com" },
          { icon: MessageCircle, label: "Supporto", value: "support@fitnessbymovera.com", href: "mailto:support@fitnessbymovera.com" },
          { icon: MapPin, label: "Sede", value: "Milano, Italia" },
        ].map((c) => (
          <Card key={c.label} className="p-5 border-border/60 bg-card">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-primary-soft text-primary flex items-center justify-center shrink-0">
                <c.icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs text-muted-foreground">
                  {c.label}
                </p>
                {c.href ? (
                  <a href={c.href} className="text-sm font-medium break-words hover:text-primary transition-base">
                    {c.value}
                  </a>
                ) : (
                  <p className="text-sm font-medium">{c.value}</p>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Card className="p-6 md:p-8 border-border/60 bg-card">
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div className="grid md:grid-cols-2 gap-5">
            <div className="space-y-2">
              <Label htmlFor="name">Nome</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                maxLength={100}
                placeholder="Mario Rossi"
              />
              {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                maxLength={255}
                placeholder="mario@studio.it"
              />
              {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="subject">Oggetto</Label>
            <Input
              id="subject"
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              maxLength={150}
              placeholder="Richiesta demo Movera"
            />
            {errors.subject && <p className="text-xs text-destructive">{errors.subject}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="message">Messaggio</Label>
            <Textarea
              id="message"
              rows={6}
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              maxLength={1000}
              placeholder="Raccontaci di te e del tuo studio..."
            />
            <div className="flex justify-between text-xs">
              <span className="text-destructive">{errors.message}</span>
              <span className="text-muted-foreground">{form.message.length}/1000</span>
            </div>
          </div>

          <div className="hidden" aria-hidden="true">
            <label htmlFor="website">Non compilare</label>
            <input id="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
          </div>

          <Button
            type="submit"
            disabled={submitting}
            className="bg-primary hover:bg-primary/90 text-primary-foreground"
          >
            <Send className="h-4 w-4" />
            {submitting ? "Invio..." : "Invia messaggio"}
          </Button>
        </form>
      </Card>
    </article>
  );
}
