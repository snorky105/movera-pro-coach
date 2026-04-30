import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { z } from "zod";
import { ArrowLeft, Loader2, Lock, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

const passwordSchema = z
  .string()
  .min(8, { message: "Minimo 8 caratteri" })
  .max(72, { message: "Massimo 72 caratteri" });

export default function ResetPassword() {
  const { toast } = useToast();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [validRecovery, setValidRecovery] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    // Supabase appends recovery tokens in the URL hash and triggers a PASSWORD_RECOVERY event.
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setValidRecovery(true);
        setChecking(false);
      }
    });

    // Fallback: if a session already exists from the recovery link, allow the form.
    supabase.auth.getSession().then(({ data }) => {
      const hash = window.location.hash || "";
      const isRecovery = hash.includes("type=recovery");
      if (data.session && isRecovery) {
        setValidRecovery(true);
      }
      setChecking(false);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) {
      toast({
        variant: "destructive",
        title: "Password non valida",
        description: parsed.error.issues[0]?.message ?? "Controlla la password",
      });
      return;
    }
    if (password !== confirm) {
      toast({
        variant: "destructive",
        title: "Le password non coincidono",
        description: "Reinserisci la stessa password nei due campi.",
      });
      return;
    }

    setSubmitting(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSubmitting(false);

    if (error) {
      toast({
        variant: "destructive",
        title: "Aggiornamento fallito",
        description: error.message,
      });
      return;
    }

    setDone(true);
    toast({ title: "Password aggiornata", description: "Verrai reindirizzato alla dashboard." });
    // Sign out then send to login so the user re-authenticates with the new password
    setTimeout(async () => {
      await supabase.auth.signOut();
      navigate("/auth", { replace: true });
    }, 1500);
  };

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!validRecovery) {
    return <Navigate to="/auth" replace />;
  }

  return (
    <div className="min-h-screen bg-background relative overflow-hidden flex flex-col">
      <div
        className="absolute -top-40 -left-40 h-[500px] w-[500px] rounded-full opacity-20 blur-3xl pointer-events-none"
        style={{ background: "hsl(var(--primary))" }}
      />

      <header className="relative container py-6">
        <Link
          to="/auth"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-base"
        >
          <ArrowLeft className="h-4 w-4" />
          Torna al login
        </Link>
      </header>

      <main className="relative flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center space-y-2">
            <h1 className="font-display text-3xl font-semibold tracking-tight">
              Imposta nuova password
            </h1>
            <p className="text-sm text-muted-foreground">
              Scegli una password sicura: almeno 8 caratteri.
            </p>
          </div>

          <Card className="p-6 border-border/60 bg-card/80 backdrop-blur-xl shadow-elevated">
            {done ? (
              <div className="flex flex-col items-center text-center gap-3 py-4">
                <CheckCircle2 className="h-10 w-10 text-primary" />
                <p className="font-medium">Password aggiornata con successo</p>
                <p className="text-sm text-muted-foreground">
                  Ti stiamo reindirizzando al login…
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="new-password">Nuova password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="new-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      maxLength={72}
                      placeholder="Almeno 8 caratteri"
                      className="pl-9 h-11"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm-password">Conferma password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="confirm-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      maxLength={72}
                      placeholder="Ripeti la password"
                      className="pl-9 h-11"
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground"
                  disabled={submitting}
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Aggiorna password
                </Button>
              </form>
            )}
          </Card>
        </div>
      </main>
    </div>
  );
}
