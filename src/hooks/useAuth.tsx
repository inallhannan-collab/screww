import { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from "react";
import { type AuthUser as User, type AuthSession as Session, isAuthRetryableFetchError } from "@supabase/supabase-js";
import { hasStoredSession, supabase } from "@/integrations/supabase/client";
import { stopPush } from "@/lib/push";
import { signInWithPhonePassword, toAuthError } from "@/services/authApi";
import { setSignedInHint } from "@/lib/authState";
import { keepIfSameSession, keepIfSameUser } from "@/lib/authIdentity";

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
  /** Mobile number + password (+ Turnstile token when captcha is enabled). */
  signIn: (
    phone: string,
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

/** Throws when a lookup fails (e.g. weak connection), so a failure is never mistaken for "homeowner". */
export async function fetchRoleFromDatabase(userId: string): Promise<Exclude<UserRole, null>> {
  const { data: roleRows, error: rolesError } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  if (rolesError) throw rolesError;
  const roles = (roleRows || []).map((r) => r.role as string);
  if (roles.includes("admin")) return "admin";
  if (roles.includes("supplier")) return "supplier";
  if (roles.includes("contractor")) return "contractor";

  // Older accounts can have a contractor/supplier profile without the matching role row
  // (the same rule as resolvePostLoginPath), so the UI no longer needs a local-storage guess.
  const [contractor, supplier] = await Promise.all([
    supabase.from("contractor_profiles").select("id").eq("user_id", userId).maybeSingle(),
    supabase.from("supplier_profiles").select("id").eq("user_id", userId).maybeSingle(),
  ]);
  if (contractor.error) throw contractor.error;
  if (supplier.error) throw supplier.error;
  if (contractor.data) return "contractor";
  if (supplier.data) return "supplier";
  return "homeowner";
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Retries for a saved sign-in that could not be renewed because of the network (about 40 s in all). */
const RESTORE_RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 10000, 15000];

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole>(null);
  const [loading, setLoading] = useState(true);
  const [authEvent, setAuthEvent] = useState<string | null>(null);
  const roleForUser = useRef<string | null>(null);

  const resolveRole = useCallback(async (userId: string): Promise<UserRole> => {
    // A weak connection must not turn a contractor or admin into a "homeowner" for the session.
    for (const delay of [0, 1000, 2500]) {
      if (delay) await wait(delay);
      try {
        const r = await fetchRoleFromDatabase(userId);
        roleForUser.current = userId;
        setRole(r);
        return r;
      } catch (e) {
        console.warn("Role lookup failed, retrying:", e);
      }
    }
    // Still failing: show the least-privileged UI for now. roleForUser stays unset, so the next
    // auth event (token refresh) or the browser coming back online looks the role up again.
    setRole("homeowner");
    return "homeowner";
  }, []);

  useEffect(() => {
    try {
      LEGACY_IDENTITY_KEYS.forEach((k) => localStorage.removeItem(k));
    } catch {
      /* storage unavailable */
    }

    let mounted = true;
    let restored = false;
    let restoreAttempt = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let currentUserId: string | null = null;

    const apply = async (currentSession: Session | null) => {
      if (!mounted) return;
      currentUserId = currentSession?.user?.id ?? null;
      // Same person, same data: keep the objects in state (see lib/authIdentity.ts), so a return to the
      // app does not make every page fetch its data again.
      setSession((prev) => keepIfSameSession(prev, currentSession));
      setUser((prev) => keepIfSameUser(prev, currentSession?.user ?? null));
      setSignedInHint(Boolean(currentSession?.user));
      if (currentSession?.user) {
        if (roleForUser.current !== currentSession.user.id) {
          await resolveRole(currentSession.user.id);
        }
      } else {
        roleForUser.current = null;
        setRole(null);
      }
      if (mounted) setLoading(false);
    };

    // The starting state. An access token lasts an hour; after that, opening or reloading the app
    // must renew it over the network first. When that request fails on a weak mobile connection,
    // supabase-js keeps the saved sign-in but reports "no session" for the moment. Treating that as
    // "signed out" sent reloads to the sign-in page, so wait and try again instead.
    const restore = async () => {
      clearTimeout(retryTimer);
      if (!mounted || restored) return;
      const { data, error } = await supabase.auth.getSession();
      if (!mounted || restored) return;
      if (
        !data.session &&
        error &&
        isAuthRetryableFetchError(error) &&
        restoreAttempt < RESTORE_RETRY_DELAYS_MS.length &&
        (await hasStoredSession())
      ) {
        retryTimer = setTimeout(() => void restore(), RESTORE_RETRY_DELAYS_MS[restoreAttempt]);
        restoreAttempt += 1;
        return;
      }
      restored = true;
      await apply(data.session);
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, currentSession) => {
      setAuthEvent(event);
      // The starting state comes from restore(); INITIAL_SESSION can report "no session" only
      // because the network was down while renewing the saved one.
      if (event === "INITIAL_SESSION") return;
      restored = true;
      clearTimeout(retryTimer);
      // Do not await Supabase calls inside the callback (can deadlock the auth client).
      setTimeout(() => void apply(currentSession), 0);
    });

    void restore();

    // Never spin forever. After 8 s show the app with what is known (a slow role lookup can still
    // finish later), unless a saved sign-in is still being renewed: then wait up to 45 s.
    const softTimer = setTimeout(() => {
      if (!mounted) return;
      if (restored) setLoading(false);
      else void hasStoredSession().then((saved) => mounted && !saved && setLoading(false));
    }, 8000);
    const hardTimer = setTimeout(() => mounted && setLoading(false), 45000);

    // Back online: finish a pending restore at once, and look up a role that failed earlier.
    const onOnline = () => {
      if (!restored) void restore();
      else if (currentUserId && roleForUser.current !== currentUserId) void resolveRole(currentUserId);
    };
    window.addEventListener("online", onOnline);

    return () => {
      mounted = false;
      subscription.unsubscribe();
      clearTimeout(retryTimer);
      clearTimeout(softTimer);
      clearTimeout(hardTimer);
      window.removeEventListener("online", onOnline);
    };
  }, [resolveRole]);

  const signIn: AuthContextType["signIn"] = async (phone, password, captchaToken) => {
    try {
      await signInWithPhonePassword(phone, password, captchaToken);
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
      // "local" ends the sign-in on this device only (it is still revoked on the server). The default,
      // "global", also ends it on the person's other phones and browsers: those carried on until their
      // login next needed renewing (within the hour), then a reload landed on the sign-in page.
      await supabase.auth.signOut({ scope: "local" });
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
