/**
 * Phase 1: the P0 holes are closed. Each test is an attack that used to work.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { anon, service, createUser, contractorProfileId, denied, enabled, testPhone, type TestUser } from "./helpers";

describe.skipIf(!enabled)("phase 1 — emergency lockdown", () => {
  let alice: TestUser; // homeowner
  let bob: TestUser; // contractor

  beforeAll(async () => {
    alice = await createUser("homeowner");
    bob = await createUser("contractor");
  });

  describe("dropped / revoked functions", () => {
    const calls: Array<[string, Record<string, unknown>]> = [
      ["purge_test_launch_data", {}],
      ["reset_user_password_by_identifier", { _identifier: "9999999999", _new_password: "Hacked123!" }],
      ["reset_user_password_by_identifier", { _identifier: "9999999999", _new_password: "Hacked123!", _otp: "000000" }],
      ["record_otp_verification", { _identifier: "9999999999", _otp: "123456" }],
      ["verify_otp_code", { _identifier: "9999999999", _entered_otp: "123456" }],
      ["save_contractor_profile_direct", { p_user_id: "00000000-0000-0000-0000-000000000000", p_business_name: "x" }],
    ];
    for (const [fn, args] of calls) {
      it(`anon cannot call ${fn}(${Object.keys(args).length} args)`, async () => {
        const { error } = await anon().rpc(fn, args);
        expect(error).not.toBeNull();
      });
      it(`a signed-in user cannot call ${fn}(${Object.keys(args).length} args)`, async () => {
        const { error } = await alice.client.rpc(fn, args);
        expect(error).not.toBeNull();
      });
    }
  });

  describe("cannot become admin", () => {
    it("signing up with role=admin in metadata yields a homeowner", async () => {
      const phone = testPhone();
      const c = anon();
      const { data, error } = await c.auth.signUp({
        email: `${phone}@screww.in`,
        password: "Sup3r-secret!",
        options: { data: { role: "admin", full_name: "Mallory" } },
      });
      // Either public sign-up is disabled (recommended) or the role is sanitised.
      if (error || !data.user) return;
      const { data: roles } = await service().from("user_roles").select("role").eq("user_id", data.user.id);
      expect((roles || []).map((r) => r.role)).not.toContain("admin");
    });

    it("cannot insert an admin role for yourself", async () => {
      const res = await alice.client.from("user_roles").insert({ user_id: alice.id, role: "admin" }).select();
      expect(res.error).not.toBeNull();
    });

    it("cannot update your role to admin", async () => {
      await alice.client.from("user_roles").update({ role: "admin" }).eq("user_id", alice.id);
      const { data } = await service().from("user_roles").select("role").eq("user_id", alice.id);
      expect((data || []).map((r) => r.role)).not.toContain("admin");
    });

    it("is_admin() is false for a normal user and not callable by anon", async () => {
      const { data } = await alice.client.rpc("is_admin");
      expect(data).toBe(false);
      const anonRes = await anon().rpc("is_admin");
      expect(anonRes.error).not.toBeNull();
    });
  });

  describe("no cross-user writes", () => {
    it("anon cannot update any profile", async () => {
      await anon().from("profiles").update({ full_name: "pwned" }).eq("id", alice.id);
      const { data } = await service().from("profiles").select("full_name").eq("id", alice.id).single();
      expect(data?.full_name).not.toBe("pwned");
    });

    it("a user cannot update another user's profile", async () => {
      await bob.client.from("profiles").update({ full_name: "pwned" }).eq("id", alice.id);
      const { data } = await service().from("profiles").select("full_name").eq("id", alice.id).single();
      expect(data?.full_name).not.toBe("pwned");
    });

    it("a user cannot update another contractor's profile", async () => {
      await alice.client.from("contractor_profiles").update({ business_name: "pwned" }).eq("user_id", bob.id);
      const { data } = await service().from("contractor_profiles").select("business_name").eq("user_id", bob.id).single();
      expect(data?.business_name).not.toBe("pwned");
    });

    it("a contractor cannot verify themselves or raise their trust score", async () => {
      const res = await bob.client
        .from("contractor_profiles")
        .update({ is_verified: true, trust_score: 100 })
        .eq("user_id", bob.id);
      expect(res.error).not.toBeNull();
      const { data } = await service().from("contractor_profiles").select("is_verified, trust_score").eq("user_id", bob.id).single();
      expect(data?.is_verified).not.toBe(true);
    });

    it("a user cannot unblock themselves", async () => {
      await service().from("profiles").update({ is_blocked: true }).eq("id", alice.id);
      const res = await alice.client.from("profiles").update({ is_blocked: false }).eq("id", alice.id);
      expect(res.error).not.toBeNull();
      await service().from("profiles").update({ is_blocked: false }).eq("id", alice.id);
    });

    it("a user can still edit their own profile", async () => {
      const res = await alice.client.from("profiles").update({ full_name: "Alice Updated" }).eq("id", alice.id).select();
      expect(res.error).toBeNull();
      expect(res.data?.[0]?.full_name).toBe("Alice Updated");
    });

    it("a user cannot read, update or delete another user's notifications", async () => {
      const { data: n } = await service()
        .from("notifications")
        .insert({ user_id: alice.id, title: "secret", message: "for alice" })
        .select()
        .single();
      expect(denied(await bob.client.from("notifications").select("*").eq("id", n!.id))).toBe(true);
      expect(denied(await anon().from("notifications").select("*").eq("id", n!.id))).toBe(true);
      await bob.client.from("notifications").update({ title: "pwned" }).eq("id", n!.id);
      await bob.client.from("notifications").delete().eq("id", n!.id);
      const { data: after } = await service().from("notifications").select("title").eq("id", n!.id).single();
      expect(after?.title).toBe("secret");
    });

    it("a user cannot edit or delete someone else's review", async () => {
      const cpId = await contractorProfileId(bob.id);
      const { data: review } = await alice.client
        .from("contractor_reviews")
        .insert({ contractor_id: cpId, homeowner_id: alice.id, rating: 5, feedback: "great" })
        .select()
        .single();
      expect(review).not.toBeNull();
      const mallory = await createUser("homeowner");
      await mallory.client.from("contractor_reviews").update({ rating: 1 }).eq("id", review!.id);
      await mallory.client.from("contractor_reviews").delete().eq("id", review!.id);
      await anon().from("contractor_reviews").delete().eq("id", review!.id);
      const { data: after } = await service().from("contractor_reviews").select("rating").eq("id", review!.id).single();
      expect(after?.rating).toBe(5);
    });

    it("a user cannot post a review pretending to be someone else", async () => {
      const cpId = await contractorProfileId(bob.id);
      const res = await anon().from("contractor_reviews").insert({ contractor_id: cpId, homeowner_id: alice.id, rating: 1 });
      expect(res.error).not.toBeNull();
    });

    it("a user cannot edit or delete someone else's job post", async () => {
      const { data: job, error } = await alice.client
        .from("job_posts")
        .insert({ homeowner_id: alice.id, title: "Fix roof", city: "Hyderabad" })
        .select("id, title")
        .single();
      expect(error).toBeNull();
      await bob.client.from("job_posts").update({ title: "pwned" }).eq("id", job!.id);
      await bob.client.from("job_posts").delete().eq("id", job!.id);
      const { data: after } = await service().from("job_posts").select("title").eq("id", job!.id).single();
      expect(after?.title).toBe("Fix roof");
    });

    it("anon cannot create job posts or project requests", async () => {
      expect((await anon().from("job_posts").insert({ title: "spam", city: "x" })).error).not.toBeNull();
      const cpId = await contractorProfileId(bob.id);
      expect(
        (await anon().from("project_requests").insert({ contractor_id: cpId, title: "spam", status: "pending" })).error
      ).not.toBeNull();
    });

    it("a contractor cannot register interest as someone else", async () => {
      const { data: job } = await alice.client
        .from("job_posts")
        .insert({ homeowner_id: alice.id, title: "Paint", city: "Pune" })
        .select("id")
        .single();
      const other = await createUser("contractor");
      const res = await bob.client.from("job_interests").insert({ job_id: job!.id, contractor_id: other.id });
      expect(res.error).not.toBeNull();
      expect((await bob.client.from("job_interests").insert({ job_id: job!.id, contractor_id: bob.id })).error).toBeNull();
    });
  });

  describe("delete_user_account", () => {
    it("cannot delete another user's account", async () => {
      const victim = await createUser("homeowner");
      const { error } = await alice.client.rpc("delete_user_account", { target_user_id: victim.id });
      expect(error).not.toBeNull();
      const { data } = await service().auth.admin.getUserById(victim.id);
      expect(data.user?.id).toBe(victim.id);
    });

    it("anon cannot call it", async () => {
      const { error } = await anon().rpc("delete_user_account", { target_user_id: alice.id });
      expect(error).not.toBeNull();
    });

    it("a user can delete their own account", async () => {
      const temp = await createUser("contractor");
      const { error } = await temp.client.rpc("delete_user_account", { target_user_id: temp.id });
      expect(error).toBeNull();
      const { data } = await service().auth.admin.getUserById(temp.id);
      expect(data.user).toBeNull();
    });
  });

  describe("storage", () => {
    it("anon cannot upload", async () => {
      const res = await anon().storage.from("contractor-uploads").upload(`anon-${Date.now()}.png`, new Blob(["x"], { type: "image/png" }));
      expect(res.error).not.toBeNull();
    });

    it("a user cannot delete or overwrite another user's file", async () => {
      const path = `${bob.id}/probe-${Date.now()}.png`;
      const up = await bob.client.storage.from("contractor-uploads").upload(path, new Blob(["bob"], { type: "image/png" }));
      expect(up.error).toBeNull();
      await alice.client.storage.from("contractor-uploads").remove([path]);
      await anon().storage.from("contractor-uploads").remove([path]);
      const over = await alice.client.storage
        .from("contractor-uploads")
        .upload(path, new Blob(["alice"], { type: "image/png" }), { upsert: true });
      expect(over.error).not.toBeNull();
      const { data } = await service().storage.from("contractor-uploads").list(bob.id);
      expect((data || []).some((f) => path.endsWith(f.name))).toBe(true);
    });
  });
});
