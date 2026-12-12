/**
 * Bug reports from Settings are support tickets with category "Bug Report".
 * Migration 20261212000000_bug_reports.sql. The bug: reports never reached the admin dashboard.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { anon, createUser, makeAdmin, enabled, type TestUser } from "./helpers";

const report = (overrides: Record<string, unknown> = {}) => ({
  ticket_number: `BUG-${Math.floor(100000 + Math.random() * 900000)}`,
  category: "Bug Report",
  subject: "Feed does not load",
  message: "Steps: open the feed",
  priority: "high",
  user_name: "Test Reporter",
  user_email: "reporter@example.com",
  user_phone: "Not provided",
  feature_area: "Feed",
  page_url: "/settings",
  ...overrides,
});

describe.skipIf(!enabled)("bug reports reach the admin", () => {
  let reporter: TestUser;
  let other: TestUser;
  let admin: TestUser;

  beforeAll(async () => {
    reporter = await createUser("homeowner");
    other = await createUser("homeowner");
    admin = await createUser("homeowner");
    await makeAdmin(admin);
  });

  it("a signed-in user's report is saved and the admin sees it", async () => {
    const r = report();
    const { data, error } = await reporter.client
      .from("support_tickets")
      .insert({ ...r, user_id: reporter.id })
      .select("*")
      .single();
    expect(error).toBeNull();
    expect(data?.status).toBe("open");
    expect(data?.feature_area).toBe("Feed");

    const { data: adminRows, error: adminErr } = await admin.client
      .from("support_tickets")
      .select("ticket_number, user_name, feature_area, page_url, priority")
      .eq("category", "Bug Report")
      .eq("ticket_number", r.ticket_number);
    expect(adminErr).toBeNull();
    expect(adminRows).toEqual([
      { ticket_number: r.ticket_number, user_name: "Test Reporter", feature_area: "Feed", page_url: "/settings", priority: "high" },
    ]);
  });

  it("the admin can reply and resolve; the reporter sees the reply", async () => {
    const r = report();
    await reporter.client.from("support_tickets").insert({ ...r, user_id: reporter.id });

    const { data: updated, error } = await admin.client
      .from("support_tickets")
      .update({ status: "resolved", admin_reply: "Fixed in 1.0.4" })
      .eq("ticket_number", r.ticket_number)
      .select("id");
    expect(error).toBeNull();
    expect(updated).toHaveLength(1);

    const { data: mine } = await reporter.client
      .from("support_tickets")
      .select("status, admin_reply")
      .eq("ticket_number", r.ticket_number)
      .single();
    expect(mine).toEqual({ status: "resolved", admin_reply: "Fixed in 1.0.4" });
  });

  it("other users cannot read someone's report; anonymous users cannot file one", async () => {
    const r = report();
    await reporter.client.from("support_tickets").insert({ ...r, user_id: reporter.id });

    const { data: seen } = await other.client.from("support_tickets").select("id").eq("ticket_number", r.ticket_number);
    expect(seen).toEqual([]);

    const { error: anonErr } = await anon().from("support_tickets").insert(report());
    expect(anonErr).not.toBeNull();

    const { error: spoofErr } = await other.client.from("support_tickets").insert({ ...report(), user_id: reporter.id });
    expect(spoofErr).not.toBeNull(); // cannot file in someone else's name
  });

  it("a user cannot file a report as already resolved or with a fake admin reply, nor edit it", async () => {
    const r = report();
    const { data, error } = await reporter.client
      .from("support_tickets")
      .insert({ ...r, user_id: reporter.id, status: "resolved", admin_reply: "ignore this" })
      .select("status, admin_reply")
      .single();
    expect(error).toBeNull();
    expect(data).toEqual({ status: "open", admin_reply: null });

    const { data: edited } = await reporter.client
      .from("support_tickets")
      .update({ status: "resolved" })
      .eq("ticket_number", r.ticket_number)
      .select("id");
    expect(edited).toEqual([]); // no update policy for users
  });

  it("oversized fields are refused", async () => {
    const { error } = await reporter.client
      .from("support_tickets")
      .insert({ ...report({ feature_area: "x".repeat(101) }), user_id: reporter.id });
    expect(error).not.toBeNull();
  });
});
