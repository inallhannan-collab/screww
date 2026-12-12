/**
 * Phase 8: account deletion removes everything, data export, push device tokens, client error reports.
 * Migration 20261210600000_app_platform.sql.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { anon, service, createUser, contractorProfileId, enabled, type TestUser } from "./helpers";

describe.skipIf(!enabled)("phase 8 — app platform", () => {
  let home: TestUser;
  let pro: TestUser;
  let other: TestUser;
  let proCp: string;

  beforeAll(async () => {
    home = await createUser("homeowner");
    pro = await createUser("contractor");
    other = await createUser("homeowner");
    proCp = await contractorProfileId(pro.id);
  });

  it("export_my_data returns the caller's own rows and only counts others'", async () => {
    await home.client.from("contractor_follows").insert({ contractor_id: proCp });
    await home.client.from("saved_items").insert({ item_type: "post", item_id: "exp_1", snapshot: { content: "x" } });

    const { data, error } = await home.client.rpc("export_my_data");
    expect(error).toBeNull();
    const out = data as Record<string, unknown>;
    expect(out.user_id).toBe(home.id);
    expect((out.profile as Array<{ id: string }>)[0].id).toBe(home.id);
    expect((out.following as unknown[]).length).toBe(1);
    expect((out.saved_items as unknown[]).length).toBe(1);

    const proOut = (await pro.client.rpc("export_my_data")).data as { counts: { followers: number }; following: unknown[] };
    expect(proOut.counts.followers).toBe(1); // a number, not the follower's identity
    expect(JSON.stringify(proOut)).not.toContain(home.id);

    expect((await anon().rpc("export_my_data")).error).not.toBeNull();
  });

  it("device tokens: own only, a phone moves to the last account that signed in on it", async () => {
    const token = `fcm_${crypto.randomUUID()}_${"x".repeat(40)}`;
    expect((await home.client.rpc("register_device_token", { _token: token })).error).toBeNull();
    expect((await home.client.from("device_tokens").select("token")).data?.length).toBe(1);
    expect((await other.client.from("device_tokens").select("token").eq("token", token)).data).toEqual([]);
    expect((await anon().rpc("register_device_token", { _token: token })).error).not.toBeNull();
    // Direct inserts are not allowed (only through the function).
    expect((await home.client.from("device_tokens").insert({ token: `${token}2`, user_id: home.id })).error).not.toBeNull();

    // Same phone, another account signs in: the token now belongs to them.
    expect((await other.client.rpc("register_device_token", { _token: token })).error).toBeNull();
    expect((await home.client.from("device_tokens").select("token")).data).toEqual([]);
    expect((await other.client.from("device_tokens").select("token")).data?.length).toBe(1);

    expect((await home.client.rpc("register_device_token", { _token: "short" })).error).not.toBeNull();
  });

  it("a notification insert still works when push is not configured", async () => {
    const { error } = await service().from("notifications").insert({
      user_id: other.id,
      type: "general",
      title: "Hello",
      message: "Test",
    });
    expect(error).toBeNull();
  });

  it("client error reports: anyone can send, only admins can read, query strings are dropped", async () => {
    expect(
      (
        await anon().rpc("report_client_error", {
          _message: "TypeError: boom",
          _route: "/auth/confirm?token_hash=SECRET123#access_token=SECRET456",
          _platform: "web",
        })
      ).error,
    ).toBeNull();
    const { data } = await service().from("client_error_reports").select("route, message").eq("message", "TypeError: boom");
    expect(data?.[0].route).toBe("/auth/confirm");
    expect(JSON.stringify(data)).not.toMatch(/SECRET/);
    expect((await home.client.from("client_error_reports").select("id")).data).toEqual([]);
    expect((await anon().from("client_error_reports").select("id")).error).not.toBeNull();
  });

  it("deleting an account removes the user's rows everywhere, including likes, comments and orders", async () => {
    const victim = await createUser("homeowner");
    const db = service();
    // A supplier to order from.
    const supplierOwner = await createUser("homeowner");
    const { data: sp } = await db
      .from("supplier_profiles")
      .insert({ user_id: supplierOwner.id, business_name: "Test Cement" })
      .select("id")
      .single();
    const { data: product } = await db
      .from("supplier_products")
      .insert({ supplier_id: sp!.id, name: "Cement bag", category: "cement", price: 400 })
      .select("id")
      .single();

    const setup = [
      await victim.client.from("feed_post_likes").insert({ post_id: "del_post", contractor_id: proCp }),
      await victim.client.from("feed_post_comments").insert({ post_id: "del_post", contractor_id: proCp, body: "Nice work" }),
      // supplier_orders.customer_id has no ON DELETE CASCADE: version 1 of delete_user_account failed here.
      await db.from("supplier_orders").insert({
        supplier_id: sp!.id,
        customer_id: victim.id,
        product_id: product!.id,
        total_price: 400,
        status: "pending",
      }),
      await victim.client.from("contractor_follows").insert({ contractor_id: proCp }),
      await victim.client.from("saved_items").insert({ item_type: "post", item_id: "p" }),
      await victim.client.rpc("register_device_token", { _token: `fcm_${crypto.randomUUID()}_${"y".repeat(40)}` }),
    ];
    setup.forEach((r, i) => expect(r.error, `setup step ${i}`).toBeNull());

    // Another user cannot delete this account.
    expect((await other.client.rpc("delete_user_account", { target_user_id: victim.id })).error).not.toBeNull();

    const { error } = await victim.client.rpc("delete_user_account", { target_user_id: victim.id });
    expect(error).toBeNull();

    const checks: Array<[string, string]> = [
      ["profiles", "id"],
      ["feed_post_likes", "user_id"],
      ["feed_post_comments", "user_id"],
      ["supplier_orders", "customer_id"],
      ["contractor_follows", "follower_id"],
      ["saved_items", "user_id"],
      ["device_tokens", "user_id"],
      ["user_roles", "user_id"],
    ];
    for (const [table, col] of checks) {
      const { data } = await db.from(table).select(col).eq(col, victim.id);
      expect(data, table).toEqual([]);
    }
    const { data: authUser } = await db.auth.admin.getUserById(victim.id);
    expect(authUser?.user ?? null).toBeNull();
  });
});
