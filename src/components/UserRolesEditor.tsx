import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { ROLE_LABELS, ROLE_PRIORITY, type AppRole, type AreaRole } from "@/lib/roles";

type Props = {
  userId: string;
  userName: string;
  roles: AppRole[];
  /** L'utente è l'admin che sta usando il pannello. */
  isSelf: boolean;
  onChanged: () => void | Promise<void>;
};

/** Aggiunge o toglie un ruolo alla volta, senza toccare gli altri. */
export function UserRolesEditor({ userId, userName, roles, isSelf, onChanged }: Props) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);

  const toggle = async (role: AreaRole, enabled: boolean) => {
    setSaving(true);
    const { error } = enabled
      ? await supabase.from("user_roles").insert({ user_id: userId, role })
      : await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", role);
    if (error) {
      toast({ title: "Errore", description: error.message, variant: "destructive" });
    } else {
      toast({
        title: enabled ? "Ruolo aggiunto" : "Ruolo rimosso",
        description: `${userName}: ${ROLE_LABELS[role]}`,
      });
    }
    await onChanged();
    setSaving(false);
  };

  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2" role="group" aria-label={`Ruoli di ${userName}`}>
      {ROLE_PRIORITY.map((role) => {
        // Un admin non può togliersi l'accesso al pannello da solo.
        const locked = role === "admin" && isSelf;
        return (
          <label
            key={role}
            className="flex items-center gap-2 text-sm"
            title={locked ? "Non puoi rimuovere il tuo ruolo admin" : undefined}
          >
            <Checkbox
              checked={roles.includes(role)}
              disabled={saving || locked}
              onCheckedChange={(v) => toggle(role, v === true)}
            />
            {ROLE_LABELS[role]}
          </label>
        );
      })}
    </div>
  );
}
