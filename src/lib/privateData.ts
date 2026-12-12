/**
 * Access to columns that are NOT selectable through the API (Phase 3).
 *
 * - job_posts.homeowner_phone        -> get_job_contacts()   (owner, admin, interested contractors)
 * - contractor phone (profiles/kyc)  -> get_contractor_contact() (signed-in users)
 * - other users' profiles            -> public_profiles view (id, full_name, avatar_url, created_at)
 */
import { supabase } from "@/integrations/supabase/client";

/** Every job_posts column except homeowner_phone. Use instead of select("*"). */
export const JOB_POST_COLUMNS =
  "id, homeowner_id, user_id, homeowner_name, title, description, trade_needed, city, budget_range, urgency, post_type, visibility, status, interested_count, created_at, updated_at";

/** Every supplier_profiles column except verification_docs_url (owner reads it via get_my_supplier_docs_url). */
export const SUPPLIER_PROFILE_COLUMNS =
  "id, user_id, business_name, approval_status, phone, location, is_verified, created_at, updated_at, portfolio_images, logo_url, display_photo_url, delivery_time, business_photo_url, onboarding_completed, bio, areas_served";

/** Adds homeowner_phone to the jobs the current user may see it for (others get ""). */
export async function attachJobContacts<T extends { id: string }>(jobs: T[]): Promise<Array<T & { homeowner_phone: string }>> {
  const ids = jobs.map((j) => j.id).filter(Boolean);
  const phones = new Map<string, string>();
  if (ids.length > 0) {
    const { data: session } = await supabase.auth.getSession();
    if (session.session) {
      const { data } = await supabase.rpc("get_job_contacts" as never, { _job_ids: ids } as never);
      for (const row of (data as Array<{ job_id: string; homeowner_phone: string }> | null) || []) {
        phones.set(row.job_id, row.homeowner_phone || "");
      }
    }
  }
  return jobs.map((j) => ({ ...j, homeowner_phone: phones.get(j.id) || "" }));
}

/** Business phone of a contractor (contractor_profiles.id or user id). Signed-in users only. */
export async function getContractorContact(contractorOrUserId: string | null | undefined): Promise<string | null> {
  if (!contractorOrUserId) return null;
  const { data: session } = await supabase.auth.getSession();
  if (!session.session) return null;
  const { data, error } = await supabase.rpc("get_contractor_contact" as never, { _contractor_id: contractorOrUserId } as never);
  if (error) return null;
  return (data as string | null) || null;
}

/** The signed-in supplier's own verification document URL. */
export async function getMySupplierDocsUrl(): Promise<string | null> {
  const { data, error } = await supabase.rpc("get_my_supplier_docs_url" as never);
  if (error) return null;
  return (data as string | null) || null;
}
