/**
 * Phase 3 (second pass): job contact after acceptance, notification abuse, project rules,
 * public_profiles as a table. Migration 20261210200000_rls_tightening.sql.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { anon, service, createUser, contractorProfileId, denied, enabled, testPhone, type TestUser } from "./helpers";

async function newJob(owner: TestUser, phone = testPhone()) {
  const { data, error } = await owner.client
    .from("job_posts")
    .insert({ homeowner_id: owner.id, title: `Job ${Math.random()}`, city: "Pune", homeowner_phone: phone })
    .select("id")
    .single();
  if (error || !data) throw error || new Error("job insert failed");
  return { id: data.id as string, phone };
}

async function contactsFor(user: TestUser, jobId: string) {
  const { data } = await user.client.rpc("get_job_contacts" as never, { _job_ids: [jobId] } as never);
  return ((data as Array<{ homeowner_phone: string }> | null) || []).map((r) => r.homeowner_phone);
}

describe.skipIf(!enabled)("phase 3b — tightening", () => {
  let home: TestUser; // homeowner
  let pro: TestUser; // contractor
  let other: TestUser; // another homeowner
  let proCp: string;

  beforeAll(async () => {
    home = await createUser("homeowner");
    pro = await createUser("contractor");
    other = await createUser("homeowner");
    proCp = await contractorProfileId(pro.id);
    await service().from("auth_rate_events").delete().like("bucket", "notify:%");
  });

  describe("job interests and the homeowner's phone", () => {
    it("anonymous visitors cannot touch job_interests", async () => {
      expect((await anon().from("job_interests").select("id").limit(1)).error).not.toBeNull();
      const job = await newJob(home);
      expect((await anon().from("job_interests").insert({ job_id: job.id, contractor_id: pro.id })).error).not.toBeNull();
    });

    it("only professionals can show interest, and never pre-accepted", async () => {
      const job = await newJob(home);
      expect((await other.client.from("job_interests").insert({ job_id: job.id, contractor_id: other.id })).error).not.toBeNull();
      expect(
        (await pro.client.from("job_interests").insert({ job_id: job.id, contractor_id: pro.id, status: "accepted" })).error,
      ).not.toBeNull();
      expect((await pro.client.from("job_interests").insert({ job_id: job.id, contractor_id: home.id })).error).not.toBeNull();
    });

    it("shares the phone only after the owner accepts", async () => {
      const job = await newJob(home);
      expect((await pro.client.from("job_interests").insert({ job_id: job.id, contractor_id: pro.id })).error).toBeNull();
      expect(await contactsFor(pro, job.id)).toEqual([]);
      expect((await pro.client.rpc("get_job_contact" as never, { _job_id: job.id } as never)).data).toBeNull();

      // The contractor cannot accept themselves, and a stranger cannot accept for the owner.
      expect((await pro.client.from("job_interests").update({ status: "accepted" }).eq("job_id", job.id)).error).not.toBeNull();
      const stranger = await other.client.rpc("respond_to_job_interest" as never, {
        _job_id: job.id,
        _contractor_id: pro.id,
        _accept: true,
      } as never);
      expect(stranger.error).not.toBeNull();
      expect(await contactsFor(pro, job.id)).toEqual([]);

      const ok = await home.client.rpc("respond_to_job_interest" as never, {
        _job_id: job.id,
        _contractor_id: pro.id,
        _accept: true,
      } as never);
      expect(ok.error).toBeNull();
      expect(await contactsFor(pro, job.id)).toEqual([job.phone]);

      // Declining takes it away again.
      await home.client.rpc("respond_to_job_interest" as never, { _job_id: job.id, _contractor_id: pro.id, _accept: false } as never);
      expect(await contactsFor(pro, job.id)).toEqual([]);
    });

    it("caps interests at 40 a day per professional", async () => {
      const spammer = await createUser("contractor");
      // Created by the service role: homeowners themselves are limited to 10 posts a day (Phase 5).
      const { data: jobs } = await service()
        .from("job_posts")
        .insert(Array.from({ length: 41 }, (_, i) => ({ homeowner_id: home.id, title: `Bulk ${i}`, city: "Pune" })))
        .select("id");
      const results: Array<unknown> = [];
      for (const job of jobs || []) {
        results.push((await spammer.client.from("job_interests").insert({ job_id: job.id, contractor_id: spammer.id })).error);
      }
      expect(results.slice(0, 40).every((e) => e === null)).toBe(true);
      expect(results[40]).not.toBeNull();
    });
  });

  describe("notifications", () => {
    const send = (from: TestUser, target: string, link: string, type = "lead") =>
      from.client.rpc("create_notification" as never, {
        _target: target,
        _type: type,
        _title: "t",
        _message: "m",
        _link: link,
        _data: { x: 1 },
      } as never);

    it("keeps links inside the app and normalises the type", async () => {
      const cases: Array<[string, string]> = [
        ["https://evil.example/login", ""],
        ["//evil.example", ""],
        ["/\\evil.example", ""],
        ["javascript:alert(1)", ""],
        ["/feed?post=123", "/feed?post=123"],
      ];
      for (const [link, expected] of cases) {
        const { data: id, error } = await send(home, pro.id, link, "<script>");
        expect(error).toBeNull();
        const { data: row } = await service().from("notifications").select("link, type, data").eq("id", id as string).single();
        expect(row?.link).toBe(expected);
        expect(row?.type).toBe("general");
        expect((row?.data as { sender_id?: string }).sender_id).toBe(home.id);
      }
    });

    it("cannot notify an unrelated homeowner", async () => {
      expect((await send(pro, other.id, "/")).error).not.toBeNull();
    });

    it("drops notifications past 60 an hour to the same person", async () => {
      const sender = await createUser("homeowner");
      const ids: Array<unknown> = [];
      for (let i = 0; i < 61; i += 1) ids.push((await send(sender, proCp, "/")).data);
      expect(ids.slice(0, 60).every((id) => typeof id === "string")).toBe(true);
      expect(ids[60]).toBeNull();
    });
  });

  describe("project request rules", () => {
    async function newRequest(status = "pending", description = "Kitchen") {
      return home.client
        .from("project_requests")
        .insert({ homeowner_id: home.id, contractor_id: proCp, title: `Req ${Math.random()}`, description, status })
        .select("id, description")
        .single();
    }

    it("a client cannot create a request that is already complete or approved by the professional", async () => {
      expect((await newRequest("completed")).error).not.toBeNull();
      expect((await newRequest("pending", "x\n[APPROVED_BY_CONTRACTOR]")).error).not.toBeNull();
      expect((await newRequest("accepted", "x\n[APPROVED_BY_HOMEOWNER]")).error).toBeNull();
    });

    it("the professional cannot confirm completion or forge the client's approval", async () => {
      const { data: req } = await newRequest();
      const id = req!.id as string;
      const upd = (patch: Record<string, unknown>) => pro.client.from("project_requests").update(patch).eq("id", id).select("id");

      expect((await upd({ status: "completed" })).error).not.toBeNull();
      expect((await upd({ description: "Kitchen\n[APPROVED_BY_HOMEOWNER]" })).error).not.toBeNull();
      expect((await upd({ description: "Kitchen\n[COMPLETION_CONFIRMED:now]" })).error).not.toBeNull();
      expect((await upd({ customer_phone: "9999999999" })).error).not.toBeNull();
      expect((await upd({ homeowner_id: pro.id })).error).not.toBeNull();

      // Its own steps work.
      expect((await upd({ description: "Kitchen\n[APPROVED_BY_CONTRACTOR]", status: "accepted" })).error).toBeNull();
      expect((await upd({ status: "in_progress" })).error).toBeNull();
      expect((await upd({ description: "Kitchen\n[APPROVED_BY_CONTRACTOR]\n[COMPLETION_REQUESTED:now]" })).error).toBeNull();

      // The client confirms; the client cannot claim the professional's steps.
      const hupd = (patch: Record<string, unknown>) => home.client.from("project_requests").update(patch).eq("id", id).select("id");
      expect(
        (await hupd({ description: "Kitchen\n[APPROVED_BY_CONTRACTOR]\n[COMPLETION_REQUESTED:now]\n[CANCELLED_BY_CONTRACTOR: x]" })).error,
      ).not.toBeNull();
      expect((await hupd({ contractor_id: proCp.replace(/.$/, "0") })).error).not.toBeNull();
      expect(
        (await hupd({ status: "completed", description: "Kitchen\n[APPROVED_BY_CONTRACTOR]\n[COMPLETION_REQUESTED:now]\n[COMPLETION_CONFIRMED:now]" }))
          .error,
      ).toBeNull();
    });
  });

  describe("public views", () => {
    it("nobody can write through public_contractor_project_experiences", async () => {
      const { data: exp } = await pro.client
        .from("contractor_project_experiences")
        .insert({ contractor_id: proCp, project_title: "Original", start_month: 1, start_year: 2024 })
        .select("id")
        .single();
      const id = exp!.id as string;
      for (const client of [anon(), home.client]) {
        const view = client.from("public_contractor_project_experiences");
        expect((await view.select("id, project_title").eq("id", id)).data?.length).toBe(1);
        expect((await client.from("public_contractor_project_experiences").update({ project_title: "pwned" }).eq("id", id)).error).not.toBeNull();
        expect((await client.from("public_contractor_project_experiences").delete().eq("id", id)).error).not.toBeNull();
        expect(
          (await client.from("public_contractor_project_experiences").insert({ contractor_id: proCp, project_title: "spam", start_month: 1, start_year: 2024 })).error,
        ).not.toBeNull();
      }
      const { data: after } = await service().from("contractor_project_experiences").select("project_title").eq("id", id).single();
      expect(after?.project_title).toBe("Original");
      expect((await anon().from("public_contractor_project_experiences").select("client_phone")).error).not.toBeNull();
    });

    it("anonymous visitors can still browse suppliers without calling has_role", async () => {
      expect((await anon().from("supplier_profiles").select("id, business_name").limit(1)).error).toBeNull();
      expect((await anon().from("supplier_products").select("id").limit(1)).error).toBeNull();
      expect((await anon().rpc("has_role" as never, { _user_id: home.id, _role: "admin" } as never)).error).not.toBeNull();
    });
  });

  describe("public_profiles", () => {
    it("is a read-only table that follows profile changes", async () => {
      expect((await anon().from("public_profiles").insert({ id: home.id, full_name: "x" })).error).not.toBeNull();
      expect(denied(await home.client.from("public_profiles").update({ full_name: "Hacked" }).eq("id", pro.id).select("id"))).toBe(true);

      await home.client.from("profiles").update({ full_name: "Renamed Owner" }).eq("id", home.id);
      const { data } = await anon().from("public_profiles").select("full_name").eq("id", home.id).single();
      expect(data?.full_name).toBe("Renamed Owner");
    });

    it("still embeds from contractor profiles", async () => {
      const { data, error } = await anon()
        .from("contractor_profiles")
        .select("id, profiles:public_profiles(full_name)")
        .eq("id", proCp)
        .single();
      expect(error).toBeNull();
      expect((data as unknown as { profiles: { full_name: string } }).profiles.full_name).toContain("Test contractor");
    });
  });
});
