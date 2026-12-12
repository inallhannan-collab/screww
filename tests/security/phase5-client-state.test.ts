/**
 * Phase 5: feed likes/comments live in the database, owned by their authors;
 * admin status only from user_roles.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { anon, createUser, contractorProfileId, makeAdmin, enabled, type TestUser } from "./helpers";

describe.skipIf(!enabled)("phase 5 — feed interactions & admin check", () => {
  let alice: TestUser;
  let bob: TestUser;
  let bobCp: string;
  const postId = `post_${Date.now()}`;

  beforeAll(async () => {
    alice = await createUser("homeowner");
    bob = await createUser("contractor");
    bobCp = await contractorProfileId(bob.id);
  });

  it("a signed-in user can like a post once, and counts are public", async () => {
    expect((await alice.client.from("feed_post_likes").insert({ post_id: postId, user_id: alice.id, contractor_id: bobCp })).error).toBeNull();
    expect((await alice.client.from("feed_post_likes").insert({ post_id: postId, user_id: alice.id })).error).not.toBeNull();
    const { data } = await anon().rpc("feed_post_stats", { _post_ids: [postId] });
    expect(data[0].likes_count).toBe(1);
    const mine = await alice.client.rpc("feed_post_stats", { _post_ids: [postId] });
    expect(mine.data[0].liked_by_me).toBe(true);
  });

  it("cannot like or comment as someone else, or anonymously", async () => {
    expect((await bob.client.from("feed_post_likes").insert({ post_id: postId, user_id: alice.id })).error).not.toBeNull();
    expect((await anon().from("feed_post_likes").insert({ post_id: postId, user_id: alice.id })).error).not.toBeNull();
    expect((await bob.client.from("feed_post_comments").insert({ post_id: postId, user_id: alice.id, body: "fake" })).error).not.toBeNull();
    expect((await anon().from("feed_post_comments").insert({ post_id: postId, body: "spam" })).error).not.toBeNull();
  });

  it("comments: author edits own; others cannot; post owner can moderate", async () => {
    const { data: c } = await alice.client
      .from("feed_post_comments")
      .insert({ post_id: postId, user_id: alice.id, contractor_id: bobCp, author_name: "Alice", body: "Nice work" })
      .select("id, created_at")
      .single();
    expect(c!.created_at).toBeTruthy();
    const mallory = await createUser("homeowner");
    await mallory.client.from("feed_post_comments").update({ body: "pwned" }).eq("id", c!.id);
    await mallory.client.from("feed_post_comments").delete().eq("id", c!.id);
    const { data: still } = await anon().from("feed_post_comments").select("body").eq("id", c!.id).single();
    expect(still!.body).toBe("Nice work");
    // contractor who owns the post can remove comments on it
    await bob.client.from("feed_post_comments").delete().eq("id", c!.id);
    const { data: gone } = await anon().from("feed_post_comments").select("id").eq("id", c!.id);
    expect(gone).toEqual([]);
  });

  it("a user cannot remove someone else's like", async () => {
    await bob.client.from("feed_post_likes").delete().eq("post_id", postId).eq("user_id", alice.id);
    const { data } = await anon().rpc("feed_post_stats", { _post_ids: [postId] });
    expect(data[0].likes_count).toBe(1);
  });

  it("is_admin() reflects user_roles only", async () => {
    const u = await createUser("homeowner");
    expect((await u.client.rpc("is_admin")).data).toBe(false);
    await makeAdmin(u);
    expect((await u.client.rpc("is_admin")).data).toBe(true);
  });
});
