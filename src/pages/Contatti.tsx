import { useState } from "react";
import { z } from "zod";
import { Mail, MapPin, MessageCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";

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

  const handleSubmit = (e: React.FormEvent) => {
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
    setTimeout(() => {
      setSubmitting(false);
      setForm({ name: "", email: "", subject: "", message: "" });
      toast({
        title: "Messaggio inviato",
        description: "Ti risponderemo entro 24 ore lavorative.",
      });
    }, 700);
  };

  return (
    <article className="space-y-12 animate-fade-in-up">
      <header className="space-y-3">
        <p className="text-xs uppercase tracking-[0.2em] text-accent font-medium">Contatti</p>
        <h1 className="font-display text-4xl md:text-5xl font-semibold tracking-tight">
          Parliamo del tuo studio.
        </h1>
        <p className="text-muted-foreground max-w-xl">
          Hai domande su Movera, vuoi una demo o cerchi supporto? Scrivici, rispondiamo
          entro 24 ore lavorative.
        </p>
      </header>

      <div className="grid md:grid-cols-3 gap-4">
        {[
          { icon: Mail, label: "Email", value: "hello@movera.app", href: "mailto:hello@movera.app" },
          { icon: MessageCircle, label: "Supporto", value: "support@movera.app", href: "mailto:support@movera.app" },
          { icon: MapPin, label: "Sede", value: "Milano, Italia" },
        ].map((c) => (
          <Card key={c.label} className="p-5 border-border/60 bg-card/60">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-primary-soft text-primary flex items-center justify-center shrink-0">
                <c.icon className="h-5 w-5" />
              </div>
              <div className="space-y-0.5">
                <p className="text-xs uppercase tracking-wider text-muted-foreground">
                  {c.label}
                </p>
                {c.href ? (
                  <a href={c.href} className="text-sm font-medium hover:text-primary transition-base">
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

      <Card className="p-6 md:p-8 border-border/60 bg-card/60">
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
