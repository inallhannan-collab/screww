import { supabase } from "@/integrations/supabase/client";
import { safeRedirectPath } from "@/lib/safeRedirect";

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
