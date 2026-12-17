import { useState } from "react";
import { Loader2 } from "lucide-react";
import { AuthLayout } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { SIGNUP_ROLES, type SignupRole } from "@/lib/roles";

/** Primo accesso di chi si è registrato senza indicare un ruolo (es. con Google). */
export default function ChooseRole() {
  const { refreshAccount, signOut } = useAuth();
  const { toast } = useToast();
  const [role, setRole] = useState<SignupRole | "">("");
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!role) return;
    setSaving(true);
    const { error } = await supabase.rpc("choose_initial_role", { _role: role });
    if (error) {
      setSaving(false);
      toast({ variant: "destructive", title: "Scelta non salvata", description: "Ricarica la pagina e riprova." });
      return;
    }
    // La pagina sparisce da sola quando i ruoli sono stati riletti.
    refreshAccount();
  };

  return (
    <AuthLayout
      title="Come userai Movera?"
      description="Scegli il tuo ruolo. Dopo potrà cambiarlo solo un amministratore."
      back={{ to: "/", label: "Torna al sito" }}
    >
      <form onSubmit={save} className="space-y-6">
        <RadioGroup value={role} onValueChange={(v) => setRole(v as SignupRole)} aria-label="Ruolo" className="gap-3">
          {SIGNUP_ROLES.map((r) => (
            <Label
              key={r.value}
              htmlFor={`role-${r.value}`}
              className="flex cursor-pointer items-start gap-3 rounded-lg border border-input p-4 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary-soft"
            >
              <RadioGroupItem id={`role-${r.value}`} value={r.value} className="mt-0.5" />
              <span className="space-y-1">
                <span className="block font-medium text-foreground">{r.label}</span>
                <span className="block text-sm font-normal text-muted-foreground">{r.hint}</span>
              </span>
            </Label>
          ))}
        </RadioGroup>
        <Button type="submit" className="w-full h-11" disabled={!role || saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Continua
        </Button>
        <Button type="button" variant="ghost" className="w-full" onClick={signOut}>Esci</Button>
      </form>
    </AuthLayout>
  );
}
