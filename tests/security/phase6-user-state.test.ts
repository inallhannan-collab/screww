/**
 * Phase 6: follows, saved posts and liked jobs live in the database, private to their owner.
 * Migration 20261210500000_user_state.sql.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { anon, service, createUser, contractorProfileId, enabled, type TestUser } from "./helpers";

describe.skipIf(!enabled)("phase 6 — per-user state in the database", () => {
  let alice: TestUser;
  let carol: TestUser;
  let pro: TestUser;
  let otherPro: TestUser;
  let proCp: string;
  let otherCp: string;

  beforeAll(async () => {
    alice = await createUser("homeowner");
    carol = await createUser("homeowner");
    pro = await createUser("contractor");
    otherPro = await createUser("contractor");
    proCp = await contractorProfileId(pro.id);
    otherCp = await contractorProfileId(otherPro.id);
  });

  it("a user follows a contractor as themselves only", async () => {
    expect((await alice.client.from("contractor_follows").insert({ contractor_id: proCp })).error).toBeNull();
    // Following on someone else's behalf is refused.
    expect(
      (await alice.client.from("contractor_follows").insert({ follower_id: carol.id, contractor_id: otherCp })).error,
    ).not.toBeNull();
    // A contractor cannot follow their own business.
    expect((await pro.client.from("contractor_follows").insert({ contractor_id: proCp })).error).not.toBeNull();
  });

  it("only the follower and the contractor can see a follow; counts are public", async () => {
    expect((await alice.client.from("contractor_follows").select("contractor_id").eq("contractor_id", proCp)).data?.length).toBe(1);
    expect((await pro.client.from("contractor_follows").select("follower_id").eq("contractor_id", proCp)).data).toEqual([
      { follower_id: alice.id },
    ]);
    expect((await carol.client.from("contractor_follows").select("follower_id").eq("contractor_id", proCp)).data).toEqual([]);
    expect((await otherPro.client.from("contractor_follows").select("follower_id").eq("contractor_id", proCp)).data).toEqual([]);
    expect((await anon().from("contractor_follows").select("follower_id").limit(1)).error).not.toBeNull();

    expect((await anon().rpc("contractor_follower_count", { _contractor_id: proCp })).data).toBe(1);
  });

  it("only the follower can unfollow", async () => {
    await pro.client.from("contractor_follows").delete().eq("contractor_id", proCp).eq("follower_id", alice.id);
    expect((await service().from("contractor_follows").select("follower_id").eq("contractor_id", proCp)).data?.length).toBe(1);
    await alice.client.from("contractor_follows").delete().eq("contractor_id", proCp);
    expect((await service().from("contractor_follows").select("follower_id").eq("contractor_id", proCp)).data?.length).toBe(0);
  });

  it("saved items are private to their owner", async () => {
    const jobId = crypto.randomUUID();
    expect(
      (
        await alice.client.from("saved_items").insert([
          { item_type: "post", item_id: "post_1", snapshot: { content: "Nice kitchen", contractorName: "Asha Interiors" } },
          { item_type: "job", item_id: jobId },
        ])
      ).error,
    ).toBeNull();
    expect((await alice.client.from("saved_items").select("item_id")).data?.length).toBe(2);
    expect((await carol.client.from("saved_items").select("item_id").eq("user_id", alice.id)).data).toEqual([]);
    expect((await anon().from("saved_items").select("item_id").limit(1)).error).not.toBeNull();
    // Writing into another user's list is refused.
    expect((await carol.client.from("saved_items").insert({ user_id: alice.id, item_type: "post", item_id: "x" })).error).not.toBeNull();
    await carol.client.from("saved_items").delete().eq("user_id", alice.id);
    expect((await service().from("saved_items").select("item_id").eq("user_id", alice.id)).data?.length).toBe(2);
  });

  it("rejects bad item types, bad job ids, inline files and oversized snapshots", async () => {
    const bad = [
      { item_type: "contractor", item_id: "x" },
      { item_type: "job", item_id: "not-a-uuid" },
      { item_type: "post", item_id: "p_inline", snapshot: { media: [{ url: "data:image/png;base64,AAAA" }] } },
      { item_type: "post", item_id: "p_big", snapshot: { content: "x".repeat(40000) } },
    ];
    for (const row of bad) {
      expect((await alice.client.from("saved_items").insert(row)).error, JSON.stringify(row).slice(0, 60)).not.toBeNull();
    }
  });

  it("imports what a device had saved, skipping unknown, own and inline items", async () => {
    const jobId = crypto.randomUUID();
    const { data, error } = await pro.client.rpc("import_local_user_state", {
      _contractor_ids: [otherPro.id /* a user id resolves to the profile */, proCp /* own: skipped */, crypto.randomUUID()],
      _posts: [
        { id: "imp_1", content: "Tiles", contractorName: "R K Tiles" },
        { id: "imp_2", content: "Inline", media: [{ type: "image", url: "data:image/jpeg;base64,AAAA" }] },
        { content: "no id" },
      ],
      _job_ids: [jobId],
    });
    expect(error).toBeNull();
    expect(data).toEqual({ follows: 1, posts: 2, jobs: 1 });

    const { data: follows } = await pro.client.from("contractor_follows").select("contractor_id");
    expect(follows).toEqual([{ contractor_id: otherCp }]);
    const { data: saved } = await pro.client.from("saved_items").select("item_id, snapshot").eq("item_type", "post").order("item_id");
    expect(saved?.map((s) => s.item_id)).toEqual(["imp_1", "imp_2"]);
    // The inline image was dropped, the text kept.
    expect(JSON.stringify(saved?.[1].snapshot)).not.toMatch(/base64/);

    // Running it again changes nothing.
    expect((await pro.client.rpc("import_local_user_state", { _contractor_ids: [otherCp] })).data).toEqual({
      follows: 0,
      posts: 0,
      jobs: 0,
    });
    expect((await anon().rpc("import_local_user_state", { _contractor_ids: [otherCp] })).error).not.toBeNull();
  });

  it("caps how many items one account can store", async () => {
    // Fill to the cap with the service role (not limited), then one more as the user.
    const rows = Array.from({ length: 2000 }, (_, i) => ({ user_id: carol.id, item_type: "post", item_id: `cap_${i}` }));
    for (let i = 0; i < rows.length; i += 500) {
      expect((await service().from("saved_items").insert(rows.slice(i, i + 500))).error).toBeNull();
    }
    const { error } = await carol.client.from("saved_items").insert({ item_type: "post", item_id: "cap_over" });
    expect(error?.message).toMatch(/up to 2000 items/);
  });
});
