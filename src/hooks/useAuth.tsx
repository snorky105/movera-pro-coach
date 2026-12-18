import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Session, User } from "@supabase/supabase-js";
import { clearDrafts } from "@/lib/drafts";
import { supabase } from "@/integrations/supabase/client";
import { HEALTH_CONSENT_VERSION } from "@/lib/consent";
import {
  readStoredRole,
  resolveActiveRole,
  storeRole,
  type AppRole,
  type AreaRole,
} from "@/lib/roles";

export type { AppRole } from "@/lib/roles";

type AuthContextValue = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  /** Tutti i ruoli dell'utente. */
  roles: AppRole[];
  /** Ruolo con cui l'utente sta usando l'app (persistito in localStorage). */
  activeRole: AreaRole | null;
  /** Ignorato se l'utente non possiede il ruolo. */
  setActiveRole: (role: AreaRole) => void;
  /** Alias di activeRole. */
  role: AreaRole | null;
  roleLoading: boolean;
  /** Registrato senza ruolo (es. con Google): deve sceglierlo prima di usare l'app. */
  needsRoleChoice: boolean;
  /** Da quando vale il consenso ai dati sanitari. null = manca: l'area atleta resta chiusa. */
  healthConsentAt: string | null;
  isAdmin: boolean;
  fullName: string | null;
  avatarUrl: string | null;
  /** Rilegge ruoli e profilo in background. */
  refreshAccount: () => void;
  signOut: () => Promise<void>;
};

type Account = {
  userId: string;
  roles: AppRole[];
  needsRoleChoice: boolean;
  healthConsentAt: string | null;
  preferredRole: string | null;
  fullName: string | null;
  avatarUrl: string | null;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadedAccount, setLoadedAccount] = useState<Account | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const queryClient = useQueryClient();
  const userId = user?.id;

  // Dati sanitari in cache: non devono sopravvivere al logout o al cambio di account.
  useEffect(() => () => queryClient.clear(), [userId, queryClient]);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setUser(newSession?.user ?? null);
    });

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setUser(data.session?.user ?? null);
      setLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  // Supabase emette un nuovo `user` anche al refresh del token: in quel caso i dati
  // si aggiornano in background, senza tornare in roleLoading (smonterebbe la pagina).
  useEffect(() => {
    if (!user) {
      setLoadedAccount(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const [rolesRes, profileRes] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", user.id),
        supabase.from("profiles").select("full_name, avatar_url").eq("id", user.id).maybeSingle(),
      ]);
      const pending =
        !rolesRes.error && !rolesRes.data?.length
          ? await supabase.from("pending_role_choices").select("user_id").eq("user_id", user.id)
          : null;
      const consent = rolesRes.data?.some((r) => r.role === "atleta")
        ? await supabase
            .from("health_consents")
            .select("granted_at")
            .eq("user_id", user.id)
            .eq("version", HEALTH_CONSENT_VERSION)
            .is("withdrawn_at", null)
            .maybeSingle()
        : null;
      if (cancelled) return;
      setLoadedAccount((prev) => {
        const known = prev?.userId === user.id ? prev : null;
        // Un errore di rete durante il refresh non deve far perdere i ruoli già noti.
        if (rolesRes.error && known) return known;
        return {
          userId: user.id,
          roles: (rolesRes.data ?? []).map((r) => r.role),
          needsRoleChoice: !!pending?.data?.length,
          // Se la rete cade si tiene il valore noto: il blocco vero è nel database.
          healthConsentAt: consent?.error ? (known?.healthConsentAt ?? null) : (consent?.data?.granted_at ?? null),
          preferredRole: known ? known.preferredRole : readStoredRole(user.id),
          fullName: profileRes.data?.full_name ?? null,
          avatarUrl: profileRes.data?.avatar_url ?? null,
        };
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [user, reloadKey]);

  // Derivato, non in stato: così non esiste un render con l'utente nuovo e i ruoli
  // vecchi o vuoti, che farebbe scattare redirect sbagliati in ProtectedRoute.
  const account = user && loadedAccount?.userId === user.id ? loadedAccount : null;
  const roles = account?.roles ?? [];
  const activeRole = resolveActiveRole(roles, account?.preferredRole ?? null);

  const setActiveRole = useCallback(
    (next: AreaRole) => {
      if (!account?.roles.includes(next)) return;
      storeRole(account.userId, next);
      setLoadedAccount({ ...account, preferredRole: next });
    },
    [account],
  );

  const refreshAccount = useCallback(() => setReloadKey((k) => k + 1), []);

  const signOut = async () => {
    clearDrafts();
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        roles,
        activeRole,
        setActiveRole,
        role: activeRole,
        roleLoading: !!user && !account,
        needsRoleChoice: account?.needsRoleChoice ?? false,
        healthConsentAt: account?.healthConsentAt ?? null,
        isAdmin: roles.includes("admin"),
        fullName: account?.fullName ?? null,
        avatarUrl: account?.avatarUrl ?? null,
        refreshAccount,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
