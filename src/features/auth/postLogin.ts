import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { safeRedirectPath } from "@/lib/safeRedirect";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The signed-in user. When the check cannot be made (weak mobile connection, busy auth lock), the
 * session this device has just saved is used instead: a failed check is not "signed out".
 */
async function signedInUser(): Promise<User | null> {
  try {
    const { data, error } = await supabase.auth.getUser();
    if (data.user) return data.user;
    // The server answered that this sign-in is not valid (any more).
    if (error && (error.status === 401 || error.status === 403)) return null;
  } catch {
    /* use the saved session */
  }
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user ?? null;
  } catch {
    return null;
  }
}

async function pathFor(userId: string, redirectParam?: string | null): Promise<string | null> {
  const [roleRes, cpRes] = await Promise.all([
    supabase.from("user_roles").select("role").eq("user_id", userId),
    supabase.from("contractor_profiles").select("onboarding_completed").eq("user_id", userId).maybeSingle(),
  ]);
  // A failed lookup is not "no role": let the caller try again rather than send a contractor home.
  if (roleRes.error || cpRes.error) return null;
  const roles = (roleRes.data || []).map((r) => String(r.role));
  const cp = cpRes.data;
  if (roles.includes("admin")) return "/admin";
  if (roles.includes("contractor") || cp) return cp?.onboarding_completed === true ? "/dashboard" : "/onboarding";
  return safeRedirectPath(redirectParam ?? null);
}

/**
 * Where a freshly signed-in user should land. Roles come from the database (user_roles,
 * contractor_profiles), never from local storage or user-editable metadata.
 * Always resolves, so the sign-in screen never stays put after a successful sign-in.
 */
export async function resolvePostLoginPath(redirectParam?: string | null): Promise<string> {
  try {
    const user = await signedInUser();
    if (!user) return "/auth";
    for (const delay of [0, 1000, 2500]) {
      if (delay) await wait(delay);
      const path = await pathFor(user.id, redirectParam);
      if (path) return path;
    }
  } catch (e) {
    console.warn("Could not work out where to go after sign-in:", e);
  }
  // Still unknown: the page asked for (or home). The dashboard and onboarding pages check the role again.
  return safeRedirectPath(redirectParam ?? null);
}
