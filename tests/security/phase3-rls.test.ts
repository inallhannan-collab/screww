/**
 * Phase 3: personal data is not readable by other users or anonymous visitors.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { anon, service, createUser, contractorProfileId, denied, enabled, type TestUser } from "./helpers";

describe.skipIf(!enabled)("phase 3 — data exposure & RLS", () => {
  let alice: TestUser; // homeowner
  let bob: TestUser; // contractor
  let carol: TestUser; // another contractor
  let bobCp: string;

  beforeAll(async () => {
    alice = await createUser("homeowner");
    bob = await createUser("contractor");
    carol = await createUser("contractor");
    bobCp = await contractorProfileId(bob.id);
  });

  describe("profiles", () => {
    it("anon cannot read profiles at all", async () => {
      expect((await anon().from("profiles").select("id, email, phone").limit(1)).error).not.toBeNull();
    });

    it("a user cannot read another user's email or phone", async () => {
      const res = await bob.client.from("profiles").select("id, email, phone").eq("id", alice.id);
      expect(denied(res)).toBe(true);
    });

    it("a user can read their own profile", async () => {
      const { data } = await alice.client.from("profiles").select("id, email, phone").eq("id", alice.id).single();
      expect(data?.email).toBe(alice.email);
    });

    it("public_profiles exposes names/avatars only", async () => {
      const { data, error } = await anon().from("public_profiles").select("*").eq("id", alice.id).single();
      expect(error).toBeNull();
      expect(Object.keys(data!).sort()).toEqual(["avatar_url", "created_at", "full_name", "id"]);
      expect((await anon().from("public_profiles").select("email")).error).not.toBeNull();
    });

    it("embedding profiles through contractor_profiles does not leak phone/email", async () => {
      const res = await anon().from("contractor_profiles").select("id, profiles(phone, email)").eq("id", bobCp);
      expect(res.error).not.toBeNull();
      const viaView = await anon().from("contractor_profiles").select("id, profiles:public_profiles(full_name)").eq("id", bobCp).single();
      expect(viaView.error).toBeNull();
    });
  });

  describe("contractor KYC", () => {
    it("contractor_profiles has no KYC columns", async () => {
      for (const col of ["aadhar_number", "govt_id_url", "business_registration_url", "reference_details"]) {
        expect((await anon().from("contractor_profiles").select(col).limit(1)).error).not.toBeNull();
      }
    });

    it("phones written into reference_contacts are moved to contractor_kyc", async () => {
      const { error } = await bob.client
        .from("contractor_profiles")
        .update({ reference_contacts: { specialty_title: "Mason", phone: "9876543210", additional_phones: ["9123456780"] } })
        .eq("user_id", bob.id);
      expect(error).toBeNull();
      const { data: pub } = await anon().from("contractor_profiles").select("reference_contacts").eq("id", bobCp).single();
      expect(pub!.reference_contacts).toEqual({ specialty_title: "Mason" });
      const { data: own } = await bob.client.from("contractor_kyc").select("contact_phone, additional_phones").eq("user_id", bob.id).single();
      expect(own!.contact_phone).toBe("9876543210");
      expect(own!.additional_phones).toEqual(["9123456780"]);
    });

    it("KYC rows are invisible to other users and anon", async () => {
      await bob.client.from("contractor_kyc").upsert({ user_id: bob.id, aadhar_number: "123412341234" });
      expect(denied(await carol.client.from("contractor_kyc").select("*").eq("user_id", bob.id))).toBe(true);
      expect((await anon().from("contractor_kyc").select("*")).error).not.toBeNull();
      expect((await carol.client.from("contractor_kyc").upsert({ user_id: bob.id, aadhar_number: "x" })).error).not.toBeNull();
    });

    it("contractor phone: anon gets nothing, signed-in users get the business number", async () => {
      expect((await anon().rpc("get_contractor_contact", { _contractor_id: bobCp })).error).not.toBeNull();
      const { data } = await alice.client.rpc("get_contractor_contact", { _contractor_id: bobCp });
      expect(data).toBe("9876543210");
    });
  });

  describe("job posts", () => {
    let jobId: string;
    beforeAll(async () => {
      const { data, error } = await alice.client
        .from("job_posts")
        .insert({ homeowner_id: alice.id, title: "Kitchen", city: "Delhi", homeowner_phone: "9000011111" })
        .select("id")
        .single();
      if (error) throw error;
      jobId = data!.id;
    });

    it("homeowner_phone is not selectable by anyone through the API", async () => {
      expect((await anon().from("job_posts").select("homeowner_phone").eq("id", jobId)).error).not.toBeNull();
      expect((await bob.client.from("job_posts").select("*").eq("id", jobId)).error).not.toBeNull();
      expect((await alice.client.from("job_posts").select("homeowner_phone").eq("id", jobId)).error).not.toBeNull();
      // filtering on it is also refused (no phone-number oracle)
      expect((await anon().from("job_posts").select("id").eq("homeowner_phone", "9000011111")).error).not.toBeNull();
    });

    it("contact phone: owner yes, unrelated or merely interested contractor no, accepted contractor yes", async () => {
      expect((await alice.client.rpc("get_job_contact", { _job_id: jobId })).data).toBe("9000011111");
      expect((await carol.client.rpc("get_job_contact", { _job_id: jobId })).data).toBeNull();
      await carol.client.from("job_interests").insert({ job_id: jobId, contractor_id: carol.id });
      expect((await carol.client.rpc("get_job_contact", { _job_id: jobId })).data).toBeNull();
      await alice.client.rpc("respond_to_job_interest" as never, { _job_id: jobId, _contractor_id: carol.id, _accept: true } as never);
      expect((await carol.client.rpc("get_job_contact", { _job_id: jobId })).data).toBe("9000011111");
      const batch = await carol.client.rpc("get_job_contacts", { _job_ids: [jobId] });
      expect(batch.data).toEqual([{ job_id: jobId, homeowner_phone: "9000011111" }]);
      expect((await anon().rpc("get_job_contact", { _job_id: jobId })).error).not.toBeNull();
    });
  });

  describe("other protected columns", () => {
    it("project experience client_phone is owner-only", async () => {
      const { data: exp, error } = await bob.client
        .from("contractor_project_experiences")
        .insert({ contractor_id: bobCp, project_title: "Villa", start_month: 1, start_year: 2024, client_name: "Mr X", client_phone: "9888877777" })
        .select("id")
        .single();
      expect(error).toBeNull();
      expect((await anon().from("contractor_project_experiences").select("client_phone")).error).not.toBeNull();
      expect((await alice.client.from("contractor_project_experiences").select("client_phone")).error).not.toBeNull();
      const { data: mine } = await bob.client.rpc("get_my_experience_client_phones");
      expect(mine).toContainEqual({ id: exp!.id, client_phone: "9888877777" });
      const { data: notMine } = await alice.client.rpc("get_my_experience_client_phones");
      expect(notMine).toEqual([]);
    });

    it("supplier verification documents are not selectable", async () => {
      expect((await anon().from("supplier_profiles").select("verification_docs_url")).error).not.toBeNull();
      expect((await alice.client.from("supplier_profiles").select("*")).error).not.toBeNull();
    });

    it("profile views are private to the profile owner", async () => {
      await anon().from("profile_views").insert({ target_id: bobCp, target_type: "contractor", target_user_id: bob.id, viewer_name: "Visitor" });
      expect(denied(await anon().from("profile_views").select("*"))).toBe(true);
      expect(denied(await alice.client.from("profile_views").select("*").eq("target_user_id", bob.id))).toBe(true);
      expect((await bob.client.from("profile_views").select("*").eq("target_user_id", bob.id)).data!.length).toBeGreaterThan(0);
      // cannot record a view impersonating someone else: the server stores the real viewer
      await alice.client.from("profile_views").insert({ target_id: bobCp, target_type: "contractor", target_user_id: bob.id, viewer_id: carol.id });
      const { data: asCarol } = await service().from("profile_views").select("id").eq("viewer_id", carol.id);
      expect(asCarol).toEqual([]);
    });

    it("support tickets are private", async () => {
      const { error } = await alice.client.from("support_tickets").insert({ user_id: alice.id, subject: "help", message: "my address is ..." });
      expect(error).toBeNull();
      expect(denied(await bob.client.from("support_tickets").select("*").eq("user_id", alice.id))).toBe(true);
      expect((await bob.client.from("support_tickets").insert({ user_id: alice.id, subject: "x", message: "x" })).error).not.toBeNull();
    });
  });

  describe("notifications", () => {
    it("cannot be inserted directly", async () => {
      expect((await alice.client.from("notifications").insert({ user_id: bob.id, title: "x", message: "x" })).error).not.toBeNull();
      expect((await anon().from("notifications").insert({ user_id: bob.id, title: "x", message: "x" })).error).not.toBeNull();
    });

    it("cannot notify an unrelated homeowner", async () => {
      const stranger = await createUser("homeowner");
      const res = await bob.client.rpc("create_notification", { _target: stranger.id, _type: "spam", _title: "Win!", _message: "click" });
      expect(res.error).not.toBeNull();
      expect((await anon().rpc("create_notification", { _target: bob.id, _type: "x", _title: "x", _message: "x" })).error).not.toBeNull();
    });

    it("can notify a contractor (by user id or contractor profile id), and a related homeowner", async () => {
      const r1 = await alice.client.rpc("create_notification", { _target: bobCp, _type: "like", _title: "Like", _message: "liked" });
      expect(r1.error).toBeNull();
      const { data: row } = await service().from("notifications").select("user_id, data").eq("id", r1.data).single();
      expect(row!.user_id).toBe(bob.id);
      expect((row!.data as { sender_id: string }).sender_id).toBe(alice.id);

      // carol expressed interest in alice's job above -> may notify alice
      const r2 = await carol.client.rpc("create_notification", { _target: alice.id, _type: "job_interest", _title: "Hi", _message: "interested" });
      expect(r2.error).toBeNull();
    });
  });

  describe("save_contractor_profile_direct", () => {
    it("the old p_user_id form no longer exists", async () => {
      const res = await alice.client.rpc("save_contractor_profile_direct", { p_user_id: bob.id, p_business_name: "pwned" });
      expect(res.error).not.toBeNull();
    });

    it("always writes the caller's own profile", async () => {
      const res = await carol.client.rpc("save_contractor_profile_direct", { p_business_name: "Carol Constructions" });
      expect(res.error).toBeNull();
      const { data: b } = await service().from("contractor_profiles").select("business_name").eq("user_id", bob.id).single();
      const { data: c } = await service().from("contractor_profiles").select("business_name").eq("user_id", carol.id).single();
      expect(b!.business_name).not.toBe("Carol Constructions");
      expect(c!.business_name).toBe("Carol Constructions");
    });

    it("anon cannot call it", async () => {
      expect((await anon().rpc("save_contractor_profile_direct", { p_business_name: "x" })).error).not.toBeNull();
    });
  });
});
