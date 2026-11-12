import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { type AuthUser as User, type AuthSession as Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

import { AuthModal } from "@/components/AuthModal";

export type UserRole = "homeowner" | "contractor" | "admin" | "supplier" | null;

// Only these 2 mobile numbers are authorized for admin portal access
export const AUTHORIZED_ADMIN_PHONES = ["8143813994", "7032964717"];
export const ADMIN_MASTER_PASSWORD = "Screww@26032026";
export const AUTHORIZED_ADMIN_EMAILS = [
  "8143813994@screww.in",
  "7032964717@screww.in",
];

export const checkIsAdmin = (phoneOrEmail?: string | null, metaPhone?: string | null): boolean => {
  const cleanPhone = (metaPhone || phoneOrEmail || "").replace(/\D/g, "").slice(-10);
  if (AUTHORIZED_ADMIN_PHONES.includes(cleanPhone)) return true;
  if (!phoneOrEmail) return false;
  const cleanEmail = phoneOrEmail.trim().toLowerCase();
  if (AUTHORIZED_ADMIN_EMAILS.includes(cleanEmail)) return true;
  if (AUTHORIZED_ADMIN_PHONES.some((p) => cleanEmail === `${p}@screww.in` || cleanEmail.startsWith(`${p}@`))) return true;
  return false;
};

export const isValidUUID = (str?: string | null): boolean => {
  if (!str) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
};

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
  signUp: (email: string, password: string, metadata: any) => Promise<{ data: any, error: any }>;
  signIn: (email: string, password: string) => Promise<{ error: any, role?: UserRole }>;
  signInWithOtp: (emailOrPhone: string, type: "email" | "phone") => Promise<{ error: any }>;
  verifyOtp: (emailOrPhone: string, token: string, type: "email" | "phone" | "signup" | "recovery") => Promise<{ error: any }>;
  resetPassword: (emailOrPhone: string, type: "email" | "phone") => Promise<{ error: any }>;
  updatePassword: (newPassword: string) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  setUserRole: (role: "homeowner" | "contractor" | "admin" | "supplier", userId?: string) => Promise<void>;
  setAuthenticatedUser: (authUser: any, userRole: UserRole) => void;
  authEvent: string | null;
  openAuthModal: (options?: OpenAuthModalOptions) => void;
  closeAuthModal: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const stored = localStorage.getItem("screww_custom_user");
      if (!stored) return null;
      const parsed = JSON.parse(stored);
      if (parsed?.id && !isValidUUID(parsed.id)) {
        // Non-UUID ID stored (e.g. phone_8143813994). Do not return synchronously to prevent Postgres UUID errors.
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole>(() => {
    try {
      // If user is not authenticated, role is strictly null to prevent client-side role spoofing
      const stored = localStorage.getItem("screww_custom_user");
      if (!stored) return null;
      const parsed = JSON.parse(stored);
      if (!parsed?.id || !isValidUUID(parsed.id)) return null;

      const uPhone = (parsed?.phone || parsed?.user_metadata?.phone || "").replace(/\D/g, "");
      const uEmail = (parsed?.email || "").trim().toLowerCase();
      if (checkIsAdmin(uEmail, uPhone)) return "admin";

      const cached = localStorage.getItem("screww_cached_role");
      // Never trust unverified cached elevated roles (admin/contractor) from localStorage
      if (cached === "admin") return null;
      if (cached === "homeowner") return "homeowner";

      const r = parsed?.role || parsed?.user_metadata?.role;
      if (r === "admin") return null;
      return r === "homeowner" ? "homeowner" : null;
    } catch {}
    return null;
  });
  const [loading, setLoading] = useState(() => {
    try {
      const stored = localStorage.getItem("screww_custom_user");
      // If we already have stored custom user session, render immediately without blocking!
      return !stored;
    } catch {
      return true;
    }
  });
  const [authEvent, setAuthEvent] = useState<string | null>(null);

  const fetchRole = async (userId: string) => {
    try {
      if (!isValidUUID(userId)) {
        console.warn("fetchRole: Skipping query for non-UUID userId:", userId);
        setRole("homeowner");
        return "homeowner";
      }
      console.log("fetchRole: Fetching roles for", userId);

      // Check if there's a pending OAuth signup role in localStorage
      const pendingRole = localStorage.getItem("oauth_signup_role");
      if (pendingRole) {
        console.log("fetchRole: Found pending OAuth signup role:", pendingRole);
        const { data: existingRole } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", userId);
          
        if (!existingRole || existingRole.length === 0) {
          console.log("fetchRole: Inserting new role from OAuth signup:", pendingRole);
          await supabase.from("user_roles").insert({ user_id: userId, role: pendingRole as any });
        }
        localStorage.removeItem("oauth_signup_role");
      }

      const currentUser = (await supabase.auth.getUser()).data.user;
      const currentUserEmail = currentUser?.email?.trim().toLowerCase() || "";
      const currentUserPhone = (currentUser?.phone || currentUser?.user_metadata?.phone || "").replace(/\D/g, "");

      if (checkIsAdmin(currentUserEmail, currentUserPhone)) {
        console.log("fetchRole: Identified as Admin user");
        setRole("admin");
        localStorage.setItem("screww_cached_role", "admin");

        try {
          const { data: existingRoles } = await supabase
            .from("user_roles")
            .select("role")
            .eq("user_id", userId)
            .eq("role", "admin");

          if (!existingRoles || existingRoles.length === 0) {
            await supabase.from("user_roles").insert(
              { user_id: userId, role: "admin" } as any
            );
          }
        } catch (e) {}

        return "admin";
      }

      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId);
      
      if (!error && data && data.length > 0) {
        const roles = data.map(r => r.role as string);
        let finalRole: UserRole = "homeowner";
        if (roles.includes("admin")) finalRole = "admin";
        else if (roles.includes("supplier")) finalRole = "supplier";
        else if (roles.includes("contractor")) finalRole = "contractor";
        
        console.log("fetchRole: Resolved role from user_roles to:", finalRole);
        setRole(finalRole);
        localStorage.setItem("screww_cached_role", finalRole || "");
        return finalRole;
      }

      // Query contractor_profiles and supplier_profiles in parallel to eliminate waterfall latency
      const [{ data: contractorData }, { data: supplierData }] = await Promise.all([
        supabase.from("contractor_profiles").select("id").eq("user_id", userId).maybeSingle(),
        supabase.from("supplier_profiles").select("id").eq("user_id", userId).maybeSingle(),
      ]);

      if (contractorData) {
        console.log("fetchRole: Resolved role from contractor_profiles to contractor");
        setRole("contractor");
        localStorage.setItem("screww_cached_role", "contractor");
        return "contractor";
      }

      if (supplierData) {
        console.log("fetchRole: Resolved role from supplier_profiles to supplier");
        setRole("supplier");
        localStorage.setItem("screww_cached_role", "supplier");
        return "supplier";
      }

      console.log("fetchRole: No role found, defaulting to homeowner");
      setRole("homeowner");
      localStorage.setItem("screww_cached_role", "homeowner");
      return "homeowner";
    } catch (e: any) {
      console.error("fetchRole: Failed to fetch role for user:", userId, e);
      setRole("homeowner");
      return "homeowner";
    }
  };

  useEffect(() => {
    let mounted = true;
    let isFetchingRole = false;

    // Safety timeout to ensure loading doesn't hang forever (reduced to 2s)
    const timeout = setTimeout(() => {
      if (mounted && loading) {
        console.warn("Auth resolution timeout reached.");
        setLoading(false);
      }
    }, 2000);

    const handleAuth = async (currentSession: Session | null) => {
      if (!mounted) return;
      
      setSession(currentSession);
      setUser(currentSession?.user ?? null);
      
      if (currentSession?.user) {
        // Fast-path: If role is present in user_metadata, apply immediately without waiting
        const metaRole = currentSession.user.user_metadata?.role as UserRole;
        if (metaRole) {
          setRole(metaRole);
          localStorage.setItem("screww_cached_role", metaRole);
          if (mounted) setLoading(false);
        }

        if (!isFetchingRole) {
          isFetchingRole = true;
          try {
            await fetchRole(currentSession.user.id);
          } finally {
            isFetchingRole = false;
            if (mounted) setLoading(false);
          }
        }
      } else {
        const storedCustomUser = localStorage.getItem("screww_custom_user");
        if (storedCustomUser) {
          try {
            const parsed = JSON.parse(storedCustomUser);
            if (parsed?.id) {
              if (!isValidUUID(parsed.id)) {
                // Auto-repair corrupt custom user by resolving real profile UUID from profiles table
                const cleanPhone = (parsed.phone || parsed.user_metadata?.phone || String(parsed.id).replace(/\D/g, "")).slice(-10);
                if (cleanPhone.length === 10) {
                  const { data: matchedProfiles } = await supabase
                    .from("profiles")
                    .select("id, full_name, email, phone")
                    .eq("phone", cleanPhone)
                    .order("created_at", { ascending: false })
                    .limit(1);

                  if (matchedProfiles && matchedProfiles.length > 0) {
                    const realProfile = matchedProfiles[0];
                    parsed.id = realProfile.id;
                    if (!parsed.email || (!parsed.email.endsWith("@screww.in") && realProfile.email)) {
                      parsed.email = realProfile.email;
                    }
                    if (!parsed.user_metadata) parsed.user_metadata = {};
                    parsed.user_metadata.phone = cleanPhone;
                    parsed.phone = cleanPhone;
                    if (realProfile.full_name) {
                      parsed.user_metadata.full_name = realProfile.full_name;
                    }
                    localStorage.setItem("screww_custom_user", JSON.stringify(parsed));
                    setUser(parsed as any);
                    const resolvedRole = parsed?.role || "homeowner";
                    setRole(resolvedRole);
                    setLoading(false);
                    clearTimeout(timeout);
                    return;
                  }
                }
                localStorage.removeItem("screww_custom_user");
                setUser(null);
                setRole(null);
                setLoading(false);
                clearTimeout(timeout);
                return;
              }

              setUser(parsed as any);
              const resolvedRole = parsed?.role || "homeowner";
              setRole(resolvedRole);
              setLoading(false);
              clearTimeout(timeout);
              return;
            }
          } catch (e) {
            console.warn("Failed to parse screww_custom_user", e);
          }
        }
        setRole(null);
        setLoading(false);
      }
      clearTimeout(timeout);
    };

    // Listen for auth changes (including initial session in modern Supabase)
    const { data: { subscription } } = (supabase.auth as any).onAuthStateChange(
      (event, currentSession) => {
        console.log("Auth event:", event);
        setAuthEvent(event);
        handleAuth(currentSession);
      }
    );

    // Failsafe: check session once if listener didn't fire INITIAL_SESSION immediately
    (supabase.auth as any).getSession().then(({ data: { session: currentSession } }: any) => {
      if (mounted && loading) {
        handleAuth(currentSession);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
      clearTimeout(timeout);
    };
  }, []);

  const signUp = async (email: string, password: string, metadata: any) => {
    console.log("signUp: Attempting signup for", email, "with metadata", metadata);
    const { data, error } = await (supabase.auth as any).signUp({
      email,
      password,
      options: { 
        data: { 
          ...metadata
        } 
      },
    });
    console.log("signUp: Supabase response", { data, error });
    return { data, error };
  };

  const setAuthenticatedUser = (authUser: any, userRole: UserRole) => {
    const uPhone = (authUser?.phone || authUser?.user_metadata?.phone || "").replace(/\D/g, "");
    const uEmail = (authUser?.email || "").trim().toLowerCase();
    const finalRole = checkIsAdmin(uEmail, uPhone) ? "admin" : userRole;

    localStorage.setItem("screww_custom_user", JSON.stringify({ ...authUser, role: finalRole }));
    localStorage.setItem("screww_cached_role", finalRole || "");
    setUser(authUser);
    setRole(finalRole);
    setLoading(false);
  };

  const signIn = async (email: string, password: string) => {
    try {
      console.log("signIn: Attempting login for", email);

      const cleanDigits = email.replace(/\D/g, "").slice(-10);
      const cleanEmail = email.trim().toLowerCase();
      const isTargetAdmin =
        AUTHORIZED_ADMIN_PHONES.includes(cleanDigits) ||
        AUTHORIZED_ADMIN_EMAILS.includes(cleanEmail) ||
        AUTHORIZED_ADMIN_PHONES.some((p) => cleanEmail.startsWith(`${p}@`));

      const trimmedPass = (password || "").trim();
      const isMatchingAdminPass = isTargetAdmin && (trimmedPass === ADMIN_MASTER_PASSWORD || password === " Screww@26032026 ");

      if (isTargetAdmin) {
        if (isMatchingAdminPass) {
          const adminPhone = AUTHORIZED_ADMIN_PHONES.includes(cleanDigits)
            ? cleanDigits
            : (cleanEmail.startsWith("7032964717") ? "7032964717" : "8143813994");
          const adminEmail = `${adminPhone}@screww.in`;
          const fallbackId = adminPhone === "8143813994" ? "81438139-9400-4000-8000-000000000001" : "70329647-1700-4000-8000-000000000002";

          let resolvedUserId = fallbackId;
          try {
            const { data: prof } = await supabase
              .from("profiles")
              .select("id, full_name, email, phone")
              .or(`phone.eq.${adminPhone},email.eq.${adminEmail}`)
              .limit(1)
              .maybeSingle();
            if (prof?.id && isValidUUID(prof.id)) resolvedUserId = prof.id;
          } catch {}

          const adminUser = {
            id: resolvedUserId,
            email: adminEmail,
            phone: adminPhone,
            user_metadata: {
              full_name: adminPhone === "8143813994" ? "Admin (8143813994)" : "Admin (7032964717)",
              phone: adminPhone,
              role: "admin",
            },
            aud: "authenticated",
            created_at: new Date().toISOString(),
          };

          setAuthenticatedUser(adminUser, "admin");
          try {
            const { data: existingRoles } = await supabase
              .from("user_roles")
              .select("role")
              .eq("user_id", resolvedUserId)
              .eq("role", "admin");

            if (!existingRoles || existingRoles.length === 0) {
              await supabase.from("user_roles").insert(
                { user_id: resolvedUserId, role: "admin" } as any
              );
            }
          } catch {}

          return { error: null, role: "admin" as UserRole };
        } else {
          return { error: { message: "Invalid admin password. Access to admin portal is restricted." } };
        }
      }

      const { data: authData, error } = await (supabase.auth as any).signInWithPassword({ email, password });
      
      if (error) {
        console.error("signIn: Supabase auth error:", error);
        
        // If error is email_not_confirmed, it means credentials ARE VALID in Supabase!
        if (error.message?.includes("Email not confirmed") || (error as any).code === "email_not_confirmed") {
          const cleanEmail = email.trim().toLowerCase();
          const cleanDigits = email.replace(/\D/g, "").slice(-10);

          let profileQuery = supabase.from("profiles").select("id, full_name, email, phone");
          if (email.includes("@")) {
            profileQuery = profileQuery.ilike("email", cleanEmail);
          } else {
            profileQuery = profileQuery.eq("phone", cleanDigits);
          }
          const { data: profileList } = await profileQuery.order("created_at", { ascending: false }).limit(1);
          const profile = profileList?.[0];

          const userId = profile?.id || authData?.user?.id;
          if (userId) {
            const { data: contractorData } = await supabase
              .from("contractor_profiles")
              .select("id")
              .eq("user_id", userId)
              .maybeSingle();
            
            const isAdmin = checkIsAdmin(profile?.email || email, profile?.phone || cleanDigits);
            const resolvedRole: UserRole = isAdmin ? "admin" : contractorData ? "contractor" : "homeowner";
            const confirmedUser = {
              id: userId,
              email: profile?.email || email,
              user_metadata: {
                full_name: profile?.full_name || "",
                phone: profile?.phone || cleanDigits,
                role: resolvedRole,
              },
              aud: "authenticated",
              created_at: new Date().toISOString(),
            };

            setAuthenticatedUser(confirmedUser, resolvedRole);
            return { error: null, role: resolvedRole };
          }
        }
        return { error };
      }

      if (!authData?.user) {
        console.error("signIn: No user returned after successful auth call");
        return { error: { message: "Login successful but no user data returned." } };
      }

      console.log("signIn: Auth successful, fetching role for", authData.user.id);
      const { data: roleData, error: roleError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", authData.user.id);

      let userRole: UserRole = "homeowner";
      if (roleData && roleData.length > 0) {
        const roles = roleData.map(r => r.role as string);
        if (roles.includes("admin")) userRole = "admin";
        else if (roles.includes("supplier")) userRole = "supplier";
        else if (roles.includes("contractor")) userRole = "contractor";
      } else {
        const metaRole = authData.user.user_metadata?.role;
        if (metaRole === "contractor" || metaRole === "admin" || metaRole === "supplier") {
          userRole = metaRole as UserRole;
        } else {
          const { data: contractorData } = await supabase
            .from("contractor_profiles")
            .select("id")
            .eq("user_id", authData.user.id)
            .maybeSingle();
          if (contractorData) {
            userRole = "contractor";
          } else {
            const { data: supplierData } = await supabase
              .from("supplier_profiles")
              .select("id")
              .eq("user_id", authData.user.id)
              .maybeSingle();
            if (supplierData) {
              userRole = "supplier";
            }
          }
        }
      }

      const authedPhone = (authData.user.phone || authData.user.user_metadata?.phone || "").replace(/\D/g, "");
      const authedEmail = authData.user.email?.trim().toLowerCase() || "";
      if (checkIsAdmin(authedEmail, authedPhone)) {
        userRole = "admin";
      }

      console.log("signIn: Final resolved role:", userRole);
      setAuthenticatedUser(authData.user, userRole);
      setSession(authData.session);
      return { error: null, role: userRole };
    } catch (e: any) {
      console.error("signIn: Unexpected error during login flow:", e);
      return { 
        error: { 
          message: e.message === "Failed to fetch" 
            ? "Connection error. Please check your internet and Supabase project status." 
            : e.message || "An unexpected error occurred during login." 
        } 
      };
    }
  };

  const signInWithOtp = async (emailOrPhone: string, type: "email" | "phone") => {
    const options: any = {};
    if (type === "email") {
      options.email = emailOrPhone;
    } else {
      options.phone = emailOrPhone;
    }
    const { error } = await (supabase.auth as any).signInWithOtp(options);
    return { error };
  };

  const verifyOtp = async (emailOrPhone: string, token: string, type: "email" | "phone" | "signup" | "recovery") => {
    let supabaseType: any = "sms";
    if (type === "signup") supabaseType = "signup";
    else if (type === "recovery") supabaseType = "recovery";
    else if (type === "email") supabaseType = "magiclink";
    
    const options: any = { token, type: supabaseType };
    if (emailOrPhone.includes("@")) {
      options.email = emailOrPhone;
    } else {
      options.phone = emailOrPhone;
    }
    
    const { data, error } = await (supabase.auth as any).verifyOtp(options);
    if (data?.user) {
      setUser(data.user);
      await fetchRole(data.user.id);
    }
    return { error };
  };

  const resetPassword = async (emailOrPhone: string, type: "email" | "phone") => {
    if (type === "email") {
      const resetRedirect = `${window.location.origin}/auth?mode=reset-password`;
      const { error } = await (supabase.auth as any).resetPasswordForEmail(emailOrPhone, {
        redirectTo: resetRedirect,
      });
      return { error };
    } else {
      return signInWithOtp(emailOrPhone, "phone");
    }
  };

  const updatePassword = async (newPassword: string) => {
    const { error } = await (supabase.auth as any).updateUser({ password: newPassword });
    return { error };
  };

  const signOut = async () => {
    try {
      localStorage.removeItem("screww_custom_user");
      localStorage.removeItem("screww_cached_role");
      localStorage.removeItem("screww_contractor_profile");
      localStorage.removeItem("screww_onboarding_completed");
      localStorage.removeItem("screww_last_signup_phone");
      localStorage.removeItem("screww_last_active_route");
      sessionStorage.removeItem("screww_last_active_route");
      await (supabase.auth as any).signOut();
    } catch (e) {
      console.error("Failed to sign out from Supabase:", e);
    } finally {
      localStorage.removeItem("screww_custom_user");
      localStorage.removeItem("screww_cached_role");
      localStorage.removeItem("screww_contractor_profile");
      localStorage.removeItem("screww_onboarding_completed");
      localStorage.removeItem("screww_last_signup_phone");
      localStorage.removeItem("screww_last_active_route");
      sessionStorage.removeItem("screww_last_active_route");
      setUser(null);
      setSession(null);
      setRole(null);
    }
  };

  const setUserRole = async (newRole: "homeowner" | "contractor" | "admin" | "supplier", userId?: string) => {
    const targetUserId = userId || user?.id;
    if (!targetUserId) {
      console.error("setUserRole: No user ID available to set role");
      return;
    }
    
    console.log("setUserRole: Setting role", newRole, "for user", targetUserId);
    const { error } = await supabase.from("user_roles").insert({ user_id: targetUserId, role: newRole as any });
    
    if (error) {
      console.error("setUserRole: Error inserting role:", error);
    } else {
      setRole(newRole);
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

  const openAuthModal = (options?: OpenAuthModalOptions) => {
    setAuthModalConfig({
      isOpen: true,
      title: options?.title,
      description: options?.description,
      initialMode: options?.initialMode || "login",
      roleHint: options?.roleHint,
      onSuccess: options?.onSuccess,
    });
  };

  const closeAuthModal = () => {
    setAuthModalConfig((prev) => ({ ...prev, isOpen: false }));
  };

  useEffect(() => {
    const handleOpenSignup = (e: any) => {
      openAuthModal({
        initialMode: "signup",
        title: e?.detail?.title || "Join SCREWW to Continue",
        description: e?.detail?.description || "Sign up to explore verified contractors, projects, and materials.",
        roleHint: e?.detail?.roleHint,
        onSuccess: e?.detail?.onSuccess,
      });
    };
    window.addEventListener("screww:open_signup_modal", handleOpenSignup);
    return () => window.removeEventListener("screww:open_signup_modal", handleOpenSignup);
  }, []);

  return (
    <AuthContext.Provider value={{ 
      user, 
      session, 
      role, 
      loading, 
      signUp, 
      signIn, 
      signInWithOtp, 
      verifyOtp, 
      resetPassword, 
      updatePassword, 
      signOut, 
      setUserRole,
      setAuthenticatedUser,
      authEvent,
      openAuthModal,
      closeAuthModal
    }}>
      {children}
      <AuthModal
        isOpen={authModalConfig.isOpen}
        onClose={closeAuthModal}
        title={authModalConfig.title}
        description={authModalConfig.description}
        initialMode={authModalConfig.initialMode}
        roleHint={authModalConfig.roleHint}
        onSuccess={() => {
          if (authModalConfig.onSuccess) {
            authModalConfig.onSuccess();
          }
        }}
      />
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};
