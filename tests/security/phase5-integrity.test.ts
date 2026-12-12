/**
 * Phase 5: integrity rules, audit log, write limits, profile views, app_config, housekeeping.
 * Migration 20261210400000_integrity_and_maintenance.sql.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { anon, service, createUser, contractorProfileId, makeAdmin, enabled, type TestUser } from "./helpers";

describe.skipIf(!enabled)("phase 5 — integrity & maintenance", () => {
  let home: TestUser;
  let pro: TestUser;
  let admin: TestUser;
  let proCp: string;

  beforeAll(async () => {
    home = await createUser("homeowner");
    pro = await createUser("contractor");
    admin = await createUser("homeowner");
    await makeAdmin(admin);
    proCp = await contractorProfileId(pro.id);
  });

  it("limits a homeowner to 10 project posts a day", async () => {
    const results: Array<unknown> = [];
    for (let i = 0; i < 11; i += 1) {
      results.push((await home.client.from("job_posts").insert({ homeowner_id: home.id, title: `Limit ${i}`, city: "Pune" })).error);
    }
    expect(results.slice(0, 10).every((e) => e === null)).toBe(true);
    expect((results[10] as { message: string } | null)?.message).toMatch(/10 projects a day/);
  });

  it("rejects out-of-range values", async () => {
    expect(
      (await pro.client.from("contractor_profiles").update({ years_experience: 500 }).eq("id", proCp).select("id")).error,
    ).not.toBeNull();
    expect((await pro.client.from("job_posts").insert({ homeowner_id: pro.id, title: "x".repeat(201), city: "Pune" })).error).not.toBeNull();
  });

  it("keeps updated_at current", async () => {
    const { data: before } = await service().from("profiles").select("updated_at").eq("id", home.id).single();
    await new Promise((r) => setTimeout(r, 20));
    await home.client.from("profiles").update({ location: "Nagpur" }).eq("id", home.id);
    const { data: after } = await service().from("profiles").select("updated_at").eq("id", home.id).single();
    expect(Date.parse(after!.updated_at)).toBeGreaterThan(Date.parse(before!.updated_at));
  });

  it("a contractor cannot review their own business", async () => {
    const { error } = await pro.client.from("contractor_reviews").insert({ contractor_id: proCp, homeowner_id: pro.id, rating: 5 });
    expect(error).not.toBeNull();
  });

  it("records role and approval changes in the audit log, readable only by admins", async () => {
    await service().from("contractor_profiles").update({ approval_status: "approved" }).eq("id", proCp);
    const { data: rows } = await admin.client.from("audit_log").select("table_name, action, changes").eq("row_id", proCp);
    expect((rows || []).some((r) => r.table_name === "contractor_profiles" && "approval_status" in (r.changes as object))).toBe(true);

    const { data: roleRows } = await admin.client.from("audit_log").select("changes").eq("table_name", "user_roles").limit(5);
    expect((roleRows || []).length).toBeGreaterThan(0); // makeAdmin() above was recorded

    expect((await home.client.from("audit_log").select("id").limit(1)).data).toEqual([]);
    expect((await anon().from("audit_log").select("id").limit(1)).error).not.toBeNull();
    expect((await home.client.from("audit_log").insert({ action: "x", table_name: "x" })).error).not.toBeNull();
  });

  it("profile views take the viewer's name from the server and ignore repeats", async () => {
    const insert = () =>
      home.client.from("profile_views").insert({
        target_id: proCp,
        target_type: "contractor",
        target_user_id: home.id, // lie: the server sets the real owner
        viewer_name: "Call 9999999999 for cheap leads",
        viewer_role: "admin",
      });
    expect((await insert()).error).toBeNull();
    expect((await insert()).error).toBeNull(); // dropped quietly
    const { data } = await service().from("profile_views").select("viewer_name, viewer_role, target_user_id").eq("viewer_id", home.id);
    expect(data?.length).toBe(1);
    expect(data![0].target_user_id).toBe(pro.id);
    expect(data![0].viewer_name).not.toMatch(/9999999999/);
    expect(data![0].viewer_role).toBe("homeowner");
  });

  it("serves public settings and keeps the rest admin-only", async () => {
    const { data } = await anon().from("app_config").select("key, value").eq("key", "min_supported_app_version").single();
    expect(typeof data?.value).toBe("string");
    expect((await home.client.from("app_config").update({ value: "99.0.0" }).eq("key", "min_supported_app_version").select("key")).data).toEqual([]);
    expect((await home.client.from("app_config").insert({ key: "evil", value: 1, is_public: true })).error).not.toBeNull();
  });

  it("housekeeping runs for the service role only", async () => {
    expect((await home.client.rpc("run_housekeeping" as never)).error).not.toBeNull();
    expect((await service().rpc("run_housekeeping" as never)).error).toBeNull();
  });
});
