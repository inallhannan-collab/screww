import { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from "react";
import { type AuthUser as User, type AuthSession as Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { stopPush } from "@/lib/push";
import { signInWithIdentifier, toAuthError } from "@/services/authApi";
import { setSignedInHint } from "@/lib/authState";
import { AddEmailGate } from "@/features/auth/AddEmailGate";

import { AuthModal } from "@/components/AuthModal";

export type UserRole = "homeowner" | "contractor" | "admin" | "supplier" | null;

/**
 * Identity model
 * --------------
 * - The Supabase session is the ONLY source of identity. There are no client-built users.
 * - The role is read from the database (user_roles, then contractor/supplier profile rows).
 *   It is never read from localStorage or from user-editable metadata.
 * - The UI role is a convenience only; every privileged action is enforced by RLS / server code.
 */

export const isValidUUID = (str?: string | null): boolean => {
  if (!str) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
};

// Keys written by the old client-side "custom user" login. Removed on startup so
// stale values can never be mistaken for an identity.
const LEGACY_IDENTITY_KEYS = ["screww_custom_user", "screww_cached_role", "screww_user_id"];

export interface OpenAuthModalOptions {
  title?: string;
  description?: string;
  initialMode?: "login" | "signup";
  roleHint?: UserRole;
  onSuccess?: () => void;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  role: UserRole;
  loading: boolean;
  /** Email or mobile number + password (+ Turnstile token when captcha is enabled). */
  signIn: (
    identifier: string,
    password: string,
    captchaToken?: string
  ) => Promise<{ error: { message: string } | null; role?: UserRole }>;
  updatePassword: (newPassword: string) => Promise<{ error: { message: string } | null }>;
  signOut: () => Promise<void>;
  /** Re-reads the user (e.g. after updating metadata) and role from Supabase. */
  refreshUser: () => Promise<void>;
  /**
   * @deprecated Display-only: merges name/avatar fields from `authUser` into the current
   * user object after a profile edit. Never changes identity or role. Use refreshUser().
   */
  setAuthenticatedUser: (authUser: Partial<User> & { user_metadata?: Record<string, unknown> }, _role?: UserRole) => void;
  authEvent: string | null;
  openAuthModal: (options?: OpenAuthModalOptions) => void;
  closeAuthModal: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export async function fetchRoleFromDatabase(userId: string): Promise<Exclude<UserRole, null>> {
  const { data: roleRows } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  const roles = (roleRows || []).map((r) => r.role as string);
  if (roles.includes("admin")) return "admin";
  if (roles.includes("supplier")) return "supplier";
  if (roles.includes("contractor")) return "contractor";

  // Older accounts can have a contractor/supplier profile without the matching role row
  // (the same rule as resolvePostLoginPath), so the UI no longer needs a local-storage guess.
  const [{ data: contractorData }, { data: supplierData }] = await Promise.all([
    supabase.from("contractor_profiles").select("id").eq("user_id", userId).maybeSingle(),
    supabase.from("supplier_profiles").select("id").eq("user_id", userId).maybeSingle(),
  ]);
  if (contractorData) return "contractor";
  if (supplierData) return "supplier";
  return "homeowner";
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole>(null);
  const [loading, setLoading] = useState(true);
  const [authEvent, setAuthEvent] = useState<string | null>(null);
  const roleForUser = useRef<string | null>(null);

  const resolveRole = useCallback(async (userId: string): Promise<UserRole> => {
    try {
      const r = await fetchRoleFromDatabase(userId);
      roleForUser.current = userId;
      setRole(r);
      return r;
    } catch (e) {
      console.error("Failed to resolve role:", e);
      setRole("homeowner");
      return "homeowner";
    }
  }, []);

  useEffect(() => {
    try {
      LEGACY_IDENTITY_KEYS.forEach((k) => localStorage.removeItem(k));
    } catch {
      /* storage unavailable */
    }

    let mounted = true;
    const timeout = setTimeout(() => {
      if (mounted) setLoading(false);
    }, 8000);

    const apply = async (currentSession: Session | null) => {
      if (!mounted) return;
      setSession(currentSession);
      setUser(currentSession?.user ?? null);
      setSignedInHint(Boolean(currentSession?.user));
      if (currentSession?.user) {
        if (roleForUser.current !== currentSession.user.id) {
          await resolveRole(currentSession.user.id);
        }
      } else {
        roleForUser.current = null;
        setRole(null);
      }
      if (mounted) {
        setLoading(false);
        clearTimeout(timeout);
      }
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, currentSession) => {
      setAuthEvent(event);
      // Do not await Supabase calls inside the callback (can deadlock the auth client).
      setTimeout(() => void apply(currentSession), 0);
    });

    supabase.auth.getSession().then(({ data }) => void apply(data.session));

    return () => {
      mounted = false;
      subscription.unsubscribe();
      clearTimeout(timeout);
    };
  }, [resolveRole]);

  const signIn: AuthContextType["signIn"] = async (identifier, password, captchaToken) => {
    try {
      await signInWithIdentifier(identifier, password, captchaToken);
      const { data } = await supabase.auth.getUser();
      if (!data.user) return { error: { message: "Could not sign in. Please try again." } };
      const r = await resolveRole(data.user.id);
      return { error: null, role: r };
    } catch (e) {
      return { error: { message: toAuthError(e).message } };
    }
  };

  const updatePassword: AuthContextType["updatePassword"] = async (newPassword) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    return { error: error ? { message: error.message } : null };
  };

  const refreshUser = async () => {
    const { data } = await supabase.auth.getUser();
    setUser(data.user ?? null);
    if (data.user) await resolveRole(data.user.id);
  };

  const setAuthenticatedUser: AuthContextType["setAuthenticatedUser"] = (authUser) => {
    setUser((prev) => {
      if (!prev || !authUser || (authUser.id && authUser.id !== prev.id)) return prev;
      return {
        ...prev,
        user_metadata: { ...(prev.user_metadata || {}), ...(authUser.user_metadata || {}) },
      };
    });
  };

  const signOut = async () => {
    try {
      [
        ...LEGACY_IDENTITY_KEYS,
        "screww_contractor_profile",
        "screww_onboarding_completed",
        "screww_last_signup_phone",
        "screww_last_active_route",
      ].forEach((k) => localStorage.removeItem(k));
      sessionStorage.removeItem("screww_last_active_route");
      // While still signed in: unlink this phone's push token so the next user does not get our alerts.
      await stopPush().catch(() => {});
      await supabase.auth.signOut();
    } catch (e) {
      console.error("Failed to sign out from Supabase:", e);
    } finally {
      roleForUser.current = null;
      setSignedInHint(false);
      setUser(null);
      setSession(null);
      setRole(null);
    }
  };

  const [authModalConfig, setAuthModalConfig] = useState<{
    isOpen: boolean;
    title?: string;
    description?: string;
    initialMode?: "login" | "signup";
    roleHint?: UserRole;
    onSuccess?: () => void;
  }>({
    isOpen: false,
  });

  const openAuthModal = useCallback((options?: OpenAuthModalOptions) => {
    setAuthModalConfig({
      isOpen: true,
      title: options?.title,
      description: options?.description,
      initialMode: options?.initialMode || "login",
      roleHint: options?.roleHint,
      onSuccess: options?.onSuccess,
    });
  }, []);

  const closeAuthModal = () => {
    setAuthModalConfig((prev) => ({ ...prev, isOpen: false }));
  };

  useEffect(() => {
    const handleOpenSignup = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      openAuthModal({
        initialMode: "signup",
        title: detail.title || "Join SCREWW to Continue",
        description: detail.description || "Sign up to explore verified contractors, projects, and materials.",
        roleHint: detail.roleHint,
        onSuccess: detail.onSuccess,
      });
    };
    window.addEventListener("screww:open_signup_modal", handleOpenSignup);
    return () => window.removeEventListener("screww:open_signup_modal", handleOpenSignup);
  }, [openAuthModal]);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        role,
        loading,
        signIn,
        updatePassword,
        signOut,
        refreshUser,
        setAuthenticatedUser,
        authEvent,
        openAuthModal,
        closeAuthModal,
      }}
    >
      {children}
      <AddEmailGate />
      <AuthModal
        isOpen={authModalConfig.isOpen}
        onClose={closeAuthModal}
        title={authModalConfig.title}
        description={authModalConfig.description}
        initialMode={authModalConfig.initialMode}
        roleHint={authModalConfig.roleHint}
        onSuccess={() => {
          authModalConfig.onSuccess?.();
        }}
      />
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};
