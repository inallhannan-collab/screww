/**
 * Every query in the app that pulls in a linked table ("embeds") must still work after the
 * hardening migrations.
 *
 * The bug: migration 20261210200000 added a second link from contractor_profiles.user_id (to
 * public_profiles), and 20261210500000 added contractor_follows, which joins contractor_profiles
 * and profiles a second way. After that, "profiles:user_id(...)" and "profiles(...)" were
 * ambiguous: the API refused them (PGRST201, HTTP 300). The contractor dashboard read the error
 * as "no profile" and sent contractors to /onboarding, which sent them back: an endless loop.
 *
 * Keep this list in step with the selects in src/. A new migration that adds another link between
 * two of these tables makes the matching query fail here first.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { service, createUser, enabled, type TestUser } from "./helpers";

const PUBLIC_CONTRACTOR_COLS =
  "id, user_id, business_name, category, city, address, areas_served, years_experience, is_verified, approval_status, banner_url, pricing_min, pricing_max, bio, reference_contacts, trust_score, portfolio_images, created_at, updated_at";
const SUPPLIER_COLS =
  "id, user_id, business_name, approval_status, phone, location, is_verified, created_at, updated_at, portfolio_images, logo_url, display_photo_url, delivery_time, business_photo_url, onboarding_completed, bio, areas_served";
const DIRECTORY =
  "id, user_id, business_name, category, city, areas_served, years_experience, is_verified, approval_status, banner_url, pricing_min, pricing_max, bio, reference_contacts, created_at, updated_at, profiles:public_profiles (avatar_url, full_name), contractor_portfolio (image_url), contractor_reviews (rating), project_requests (id, status)";

const QUERIES: Array<[where: string, table: string, select: string]> = [
  ["ContractorDashboard profile", "contractor_profiles", "*, profiles:profiles!contractor_profiles_user_id_fkey (phone, avatar_url, full_name, email)"],
  ["ContractorDashboard reviews", "contractor_reviews", "*, profiles:public_profiles(full_name)"],
  ["ContractorDashboard requests, JobBoard", "project_requests", "*, profiles:public_profiles(full_name)"],
  ["ContractorEditProfileModal", "contractor_profiles", "*, profiles!contractor_profiles_user_id_fkey(*), contractor_portfolio(*)"],
  ["ContractorOnboarding", "contractor_profiles", "*, profiles!contractor_profiles_user_id_fkey(full_name, phone, avatar_url)"],
  ["ContractorProfile", "contractor_profiles", `${PUBLIC_CONTRACTOR_COLS}, profiles:public_profiles (*), contractor_portfolio (*), trust_score_components (*)`],
  ["ContractorProfile fallback", "contractor_profiles", "*, profiles:public_profiles (*), contractor_portfolio (*)"],
  ["ContractorProfile reviews", "contractor_reviews", "*, homeowner:public_profiles!contractor_reviews_homeowner_id_public_fkey(id, full_name, avatar_url)"],
  ["ContractorFollowers, FeedAnalytics, FeedPostComposer", "contractor_profiles", "id, user_id, business_name, profiles:public_profiles(full_name, avatar_url)"],
  ["Contractors, Interior, Planner", "contractor_profiles", DIRECTORY],
  ["HomeownerDashboard requests", "project_requests", "*, contractor_profiles (business_name, category), contractor_reviews (id, rating, feedback)"],
  ["HomeownerDashboard inquiries", "supplier_requests", "*, supplier_profiles (business_name), supplier_reviews (id, rating, feedback)"],
  ["SupplierDashboard profile", "supplier_profiles", `${SUPPLIER_COLS}, profiles(avatar_url)`],
  ["SupplierDashboard reviews", "supplier_reviews", "*, homeowner:homeowner_id(full_name, avatar_url)"],
  ["SupplierProfile", "supplier_profiles", `${SUPPLIER_COLS}, profiles:public_profiles (*), supplier_materials (*)`],
  ["SupplierProfile reviews", "supplier_reviews", "*, profiles:homeowner_id (full_name, avatar_url)"],
  ["Suppliers", "supplier_profiles", "id, user_id, business_name, profiles:public_profiles (avatar_url), supplier_reviews (rating), supplier_materials(*)"],
];

describe.skipIf(!enabled)("queries with linked tables", () => {
  it.each(QUERIES)("%s works (%s)", async (_where, table, select) => {
    const { error } = await service().from(table).select(select).limit(1);
    expect(error?.code ?? null, error?.message).toBeNull();
  });

  describe("a new contractor", () => {
    let bob: TestUser;
    beforeAll(async () => {
      bob = await createUser("contractor");
    });

    it("loads their own dashboard profile, with their account details", async () => {
      const { data, error } = await bob.client
        .from("contractor_profiles")
        .select("*, profiles:profiles!contractor_profiles_user_id_fkey (phone, avatar_url, full_name, email)")
        .eq("user_id", bob.id)
        .maybeSingle();
      expect(error).toBeNull();
      expect(data?.user_id).toBe(bob.id);
      expect(data?.profiles).not.toBeNull();
    });

    it("the old dashboard query is refused as ambiguous (the cause of the loop)", async () => {
      const { error } = await bob.client
        .from("contractor_profiles")
        .select("*, profiles:user_id (phone, avatar_url, full_name, email)")
        .eq("user_id", bob.id)
        .maybeSingle();
      expect(error?.code).toBe("PGRST201");
    });
  });
});
