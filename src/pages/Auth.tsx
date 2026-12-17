import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { z } from "zod";
import { Loader2, Mail, Lock, User as UserIcon, Briefcase } from "lucide-react";
import { AuthLayout } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

const ROLES = [
  { value: "coach", label: "Coach / Personal Trainer" },
  { value: "atleta", label: "Atleta" },
  { value: "nutrizionista", label: "Nutrizionista" },
] as const;
type RoleValue = (typeof ROLES)[number]["value"];

const emailSchema = z
  .string()
  .trim()
  .email({ message: "Email non valida" })
  .max(255, { message: "Email troppo lunga" });
const passwordSchema = z
  .string()
  .min(8, { message: "Minimo 8 caratteri" })
  .max(72, { message: "Massimo 72 caratteri" });
const nameSchema = z
  .string()
  .trim()
  .min(2, { message: "Minimo 2 caratteri" })
  .max(100, { message: "Massimo 100 caratteri" });

const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, "Password richiesta") });
const signupSchema = z.object({
  fullName: nameSchema,
  email: emailSchema,
  password: passwordSchema,
  role: z.enum(["coach", "atleta", "nutrizionista"]),
});

export default function AuthPage() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as { from?: string; tab?: "signup" } | null;
  const from = state?.from ?? "/app";

  const [tab, setTab] = useState<"login" | "signup">(state?.tab ?? "login");
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSent, setForgotSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  // form state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [signupName, setSignupName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupRole, setSignupRole] = useState<RoleValue>("coach");

  useEffect(() => {
    if (!authLoading && user) navigate(from, { replace: true });
  }, [user, authLoading, from, navigate]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }
  if (user) return <Navigate to={from} replace />;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = loginSchema.safeParse({ email: loginEmail, password: loginPassword });
    if (!parsed.success) {
      toast({
        variant: "destructive",
        title: "Dati non validi",
        description: parsed.error.issues[0]?.message ?? "Controlla i campi",
      });
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });
    setSubmitting(false);
    if (error) {
      toast({
        variant: "destructive",
        title: "Accesso fallito",
        description:
          error.message === "Invalid login credentials"
            ? "Email o password errate"
            : error.message,
      });
      return;
    }
    toast({ title: "Bentornato!", description: "Accesso effettuato." });
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = signupSchema.safeParse({
      fullName: signupName,
      email: signupEmail,
      password: signupPassword,
      role: signupRole,
    });
    if (!parsed.success) {
      toast({
        variant: "destructive",
        title: "Dati non validi",
        description: parsed.error.issues[0]?.message ?? "Controlla i campi",
      });
      return;
    }
    setSubmitting(true);
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        emailRedirectTo: `${window.location.origin}/app`,
        data: { full_name: parsed.data.fullName, role: parsed.data.role },
      },
    });
    setSubmitting(false);
    if (error) {
      toast({
        variant: "destructive",
        title: "Registrazione fallita",
        description: error.message.includes("already registered")
          ? "Esiste già un account con questa email"
          : error.message,
      });
      return;
    }
    // Senza sessione Supabase aspetta la conferma dell'indirizzo.
    toast(
      data.session
        ? { title: "Account creato", description: "Stai per essere reindirizzato alla dashboard." }
        : { title: "Controlla la tua email", description: "Apri il link che ti abbiamo inviato per attivare l'account." },
    );
  };

  const handleGoogle = async () => {
    setGoogleLoading(true);
    // Se va a buon fine il browser lascia la pagina per quella di Google.
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/app` },
    });
    if (error) {
      setGoogleLoading(false);
      toast({
        variant: "destructive",
        title: "Login Google fallito",
        description: error.message,
      });
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = emailSchema.safeParse(forgotEmail);
    if (!parsed.success) {
      toast({
        variant: "destructive",
        title: "Email non valida",
        description: parsed.error.issues[0]?.message ?? "Controlla l'indirizzo",
      });
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setSubmitting(false);
    if (error) {
      toast({
        variant: "destructive",
        title: "Invio fallito",
        description: error.message,
      });
      return;
    }
    // Always show success to avoid leaking which emails are registered
    setForgotSent(true);
  };

  const exitForgot = () => {
    setForgotMode(false);
    setForgotSent(false);
    setForgotEmail("");
  };

  return (
    <AuthLayout
      title={forgotMode ? "Recupera la password" : tab === "login" ? "Accedi a Movera" : "Crea il tuo account"}
      description={
        forgotMode
          ? "Ti inviamo un link per sceglierne una nuova."
          : tab === "login"
            ? "Coach, nutrizionisti e atleti entrano da qui."
            : "È gratis e non serve una carta."
      }
      back={{ to: "/", label: "Torna al sito" }}
    >
            {forgotMode ? (
              forgotSent ? (
                <div className="space-y-5 text-center py-2">
                  <div className="mx-auto h-12 w-12 rounded-full bg-primary-soft text-primary flex items-center justify-center">
                    <Mail className="h-5 w-5" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="font-display text-lg font-bold">Controlla la tua email</h2>
                    <p className="text-sm text-muted-foreground">
                      Se l'indirizzo <span className="text-foreground font-medium">{forgotEmail}</span> è
                      registrato, riceverai un link per reimpostare la password. Controlla anche lo spam.
                    </p>
                  </div>
                  <Button variant="outline" className="w-full h-11" onClick={exitForgot}>
                    Torna al login
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleForgot} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="forgot-email">Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="forgot-email"
                        type="email"
                        autoComplete="email"
                        required
                        maxLength={255}
                        placeholder="tu@esempio.it"
                        className="pl-9 h-11"
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground"
                    disabled={submitting}
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Invia link di recupero
                  </Button>
                  <button
                    type="button"
                    onClick={exitForgot}
                    className="block w-full text-center text-sm text-muted-foreground hover:text-foreground transition-base"
                  >
                    Torna al login
                  </button>
                </form>
              )
            ) : (
            <Tabs value={tab} onValueChange={(v) => setTab(v as "login" | "signup")} className="space-y-5">
              <TabsList className="grid grid-cols-2 w-full">
                <TabsTrigger value="login">Accedi</TabsTrigger>
                <TabsTrigger value="signup">Registrati</TabsTrigger>
              </TabsList>

              <Button
                type="button"
                variant="outline"
                className="w-full h-11"
                onClick={handleGoogle}
                disabled={googleLoading || submitting}
              >
                {googleLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <GoogleIcon />
                )}
                Continua con Google
              </Button>

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-border/60" />
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="bg-background px-3 text-muted-foreground">
                    oppure
                  </span>
                </div>
              </div>

              <TabsContent value="login" className="space-y-4 mt-0">
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="login-email">Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="login-email"
                        type="email"
                        autoComplete="email"
                        required
                        placeholder="tu@esempio.it"
                        className="pl-9 h-11"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="login-password">Password</Label>
                      <button
                        type="button"
                        onClick={() => setForgotMode(true)}
                        className="text-xs text-muted-foreground hover:text-primary transition-base"
                      >
                        Password dimenticata?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="login-password"
                        type="password"
                        autoComplete="current-password"
                        required
                        placeholder="••••••••"
                        className="pl-9 h-11"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground"
                    disabled={submitting}
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Accedi
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="signup" className="space-y-4 mt-0">
                <form onSubmit={handleSignup} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="signup-name">Nome completo</Label>
                    <div className="relative">
                      <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="signup-name"
                        type="text"
                        autoComplete="name"
                        required
                        maxLength={100}
                        placeholder="Mario Rossi"
                        className="pl-9 h-11"
                        value={signupName}
                        onChange={(e) => setSignupName(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-email">Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="signup-email"
                        type="email"
                        autoComplete="email"
                        required
                        maxLength={255}
                        placeholder="tu@esempio.it"
                        className="pl-9 h-11"
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-password">Password</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="signup-password"
                        type="password"
                        autoComplete="new-password"
                        required
                        minLength={8}
                        maxLength={72}
                        placeholder="Almeno 8 caratteri"
                        className="pl-9 h-11"
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-role">Sono un</Label>
                    <Select
                      value={signupRole}
                      onValueChange={(v) => setSignupRole(v as RoleValue)}
                    >
                      <SelectTrigger id="signup-role" className="h-11 pl-9 relative">
                        <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                        <SelectValue placeholder="Seleziona il tuo ruolo" />
                      </SelectTrigger>
                      <SelectContent>
                        {ROLES.map((r) => (
                          <SelectItem key={r.value} value={r.value}>
                            {r.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    type="submit"
                    className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground"
                    disabled={submitting}
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Crea account
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
            )}
          <p className="mt-6 text-sm text-muted-foreground">
            Continuando accetti i nostri{" "}
            <Link to="/termini" className="text-foreground hover:underline">
              Termini
            </Link>{" "}
            e la{" "}
            <Link to="/privacy" className="text-foreground hover:underline">
              Privacy Policy
            </Link>
            .
          </p>
    </AuthLayout>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.7-6-6.2s2.7-6.2 6-6.2c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.2 14.6 2.3 12 2.3 6.9 2.3 2.8 6.4 2.8 12s4.1 9.7 9.2 9.7c5.3 0 8.8-3.7 8.8-9 0-.6-.1-1.1-.2-1.5H12z"
      />
    </svg>
  );
}
