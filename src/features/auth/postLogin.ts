import { supabase } from "@/integrations/supabase/client";
import { safeRedirectPath } from "@/lib/safeRedirect";
import { readOAuthIntent } from "@/services/authApi";

/**
 * Where a freshly signed-in user should land. Roles come from the database (user_roles,
 * contractor_profiles), never from local storage or user-editable metadata.
 */
export async function resolvePostLoginPath(redirectParam?: string | null): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "/auth";

  const [{ data: roleRows }, { data: cp }] = await Promise.all([
    supabase.from("user_roles").select("role").eq("user_id", user.id),
    supabase.from("contractor_profiles").select("onboarding_completed").eq("user_id", user.id).maybeSingle(),
  ]);
  const roles = (roleRows || []).map((r) => String(r.role));

  if (roles.includes("admin")) return "/admin";
  if (roles.includes("contractor") || cp) return cp?.onboarding_completed === true ? "/dashboard" : "/onboarding";
  return safeRedirectPath(redirectParam ?? null);
}

/**
 * After Google sign-in: a brand-new account that chose "Professional" before leaving for Google gets
 * the contractor role (self-service roles only; the database refuses 'admin').
 */
export async function applyOAuthIntent(): Promise<{ redirect?: string }> {
  const intent = readOAuthIntent();
  if (intent.role !== "contractor") return { redirect: intent.redirect };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { redirect: intent.redirect };
  const isNew = Date.now() - new Date(user.created_at).getTime() < 10 * 60 * 1000;
  if (isNew) {
    await supabase.from("user_roles").upsert({ user_id: user.id, role: "contractor" }, { onConflict: "user_id,role", ignoreDuplicates: true });
  }
  return { redirect: intent.redirect };
}
