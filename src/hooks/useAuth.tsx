import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { type AuthUser as User, type AuthSession as Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

type UserRole = "homeowner" | "contractor" | "admin" | "supplier" | null;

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
  authEvent: string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole>(null);
  const [loading, setLoading] = useState(true);
  const [authEvent, setAuthEvent] = useState<string | null>(null);

  const fetchRole = async (userId: string) => {
    try {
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

      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId);
      
      if (error) throw error;
      
      if (!data || data.length === 0) {
        console.log("fetchRole: No role found, defaulting to homeowner");
        setRole("homeowner");
        return "homeowner";
      }

      // If multiple roles exist (e.g. user was a homeowner then became an admin)
      // prioritize the "highest" role
      const roles = data.map(r => r.role as string);
      let finalRole: UserRole = "homeowner";
      
      if (roles.includes("admin")) finalRole = "admin";
      else if (roles.includes("supplier")) finalRole = "supplier";
      else if (roles.includes("contractor")) finalRole = "contractor";
      
      console.log("fetchRole: Resolved role to:", finalRole);
      setRole(finalRole);
      return finalRole;
    } catch (e: any) {
      console.error("fetchRole: Failed to fetch role for user:", userId, e);
      // Detailed logging for "Failed to fetch"
      if (e instanceof TypeError && e.message === "Failed to fetch") {
        console.error("fetchRole: Network error detected. Check Supabase connection and URL in .env");
      }
      
      // Fallback to homeowner instead of null to prevent blank landing pages
      setRole("homeowner");
      return "homeowner";
    }
  };

  useEffect(() => {
    let mounted = true;
    let isFetchingRole = false;

    // Safety timeout to ensure loading doesn't hang forever
    const timeout = setTimeout(() => {
      if (mounted && loading) {
        console.warn("Auth resolution timeout reached.");
        setLoading(false);
      }
    }, 5000);

    const handleAuth = async (currentSession: Session | null) => {
      if (!mounted) return;
      
      setSession(currentSession);
      setUser(currentSession?.user ?? null);
      
      if (currentSession?.user) {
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

  const signIn = async (email: string, password: string) => {
    try {
      console.log("signIn: Attempting login for", email);
      const { data: authData, error } = await (supabase.auth as any).signInWithPassword({ email, password });
      
      if (error) {
        console.error("signIn: Supabase auth error:", error);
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

      if (roleError) {
        console.error("signIn: Error fetching user role:", roleError);
        // We still let them in as homeowner if role fetch fails
      }

      let userRole: UserRole = "homeowner";
      if (roleData && roleData.length > 0) {
        const roles = roleData.map(r => r.role as string);
        if (roles.includes("admin")) userRole = "admin";
        else if (roles.includes("supplier")) userRole = "supplier";
        else if (roles.includes("contractor")) userRole = "contractor";
      }

      console.log("signIn: Final resolved role:", userRole);
      // Immediately sync role into context state so callers can redirect reliably
      setRole(userRole);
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
      const { error } = await (supabase.auth as any).resetPasswordForEmail(emailOrPhone, {
        redirectTo: window.location.origin + "/auth?step=reset-password",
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
      await (supabase.auth as any).signOut();
    } catch (e) {
      console.error("Failed to sign out from Supabase:", e);
    } finally {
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
      authEvent
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};
