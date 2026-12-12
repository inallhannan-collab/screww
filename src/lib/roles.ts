import type { User } from "@supabase/supabase-js";
import type { UserRole } from "@/hooks/useAuth";

/**
 * UI only: should this signed-in user see the contractor experience?
 *
 * Uses the database role from useAuth (user_roles, then contractor/supplier profile rows).
 * While that role is still loading (null), the sign-up hint in user_metadata gives a first paint.
 * user_metadata is editable by the user, so this never grants anything: row-level security and
 * server functions decide what a user can actually read or write.
 */
export function isContractorAccount(user: User | null | undefined, role: UserRole | undefined): boolean {
  if (!user) return false;
  if (role) return role === "contractor";
  const meta = (user.user_metadata || {}) as { role?: unknown; account_type?: unknown };
  return meta.role === "contractor" || meta.account_type === "contractor";
}
