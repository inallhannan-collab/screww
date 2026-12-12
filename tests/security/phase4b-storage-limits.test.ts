/**
 * Phase 4 (second pass): bucket limits, no overwrites, no inline base64, orphan finder.
 * Migration 20261210300000_storage_limits.sql. The quota itself is checked in SQL (it needs
 * hundreds of files); see docs/hardening/04-storage.md for the query.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { service, createUser, enabled, type TestUser } from "./helpers";

const png = () =>
  new Blob(
    [Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0))],
    { type: "image/png" },
  );

describe.skipIf(!enabled)("phase 4b — storage limits", () => {
  let user: TestUser;
  const bucket = () => user.client.storage.from("contractor-uploads");

  beforeAll(async () => {
    user = await createUser("contractor");
  });

  it("accepts a normal photo with a long cache lifetime", async () => {
    const path = `${user.id}/posts/${Date.now()}_abcd1234.png`;
    expect((await bucket().upload(path, png(), { cacheControl: "31536000", contentType: "image/png" })).error).toBeNull();
  });

  it("rejects Office documents and oversize files", async () => {
    const doc = new Blob(["PK fake docx"], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
    expect((await bucket().upload(`${user.id}/posts/${Date.now()}.docx`, doc)).error).not.toBeNull();

    const big = new Blob([new Uint8Array(21 * 1024 * 1024)], { type: "video/mp4" });
    expect((await bucket().upload(`${user.id}/posts/${Date.now()}.mp4`, big)).error).not.toBeNull();
  });

  it("never overwrites an existing file", async () => {
    const path = `${user.id}/posts/${Date.now()}_overwrite.png`;
    expect((await bucket().upload(path, png())).error).toBeNull();
    expect((await bucket().upload(path, png(), { upsert: true })).error).not.toBeNull();
  });

  it("reports the user's own usage", async () => {
    const { data, error } = await user.client.rpc("my_storage_usage" as never);
    expect(error).toBeNull();
    const row = (data as Array<{ bucket: string; files: number; max_files: number }>).find((r) => r.bucket === "contractor-uploads");
    expect(row && row.files >= 1 && row.max_files === 600).toBe(true);
  });

  it("refuses new base64 files inside database rows", async () => {
    const inline = "data:image/png;base64,iVBORw0KGgo=";
    const res = await user.client.from("profiles").update({ avatar_url: inline }).eq("id", user.id).select("id");
    expect(res.error).not.toBeNull();
    // Normal URLs are fine.
    const ok = await user.client
      .from("profiles")
      .update({ avatar_url: "https://example.supabase.co/storage/v1/object/public/contractor-uploads/x.webp" })
      .eq("id", user.id)
      .select("id");
    expect(ok.error).toBeNull();
  });

  it("the orphan finder is for the service role only", async () => {
    expect((await user.client.rpc("storage_orphans" as never, { _min_age: "0 seconds", _limit: 5 } as never)).error).not.toBeNull();
    const { data, error } = await service().rpc("storage_orphans" as never, { _min_age: "0 seconds", _limit: 5000 } as never);
    expect(error).toBeNull();
    const names = ((data as Array<{ name: string }>) || []).map((r) => r.name);
    // The avatar referenced above is not in storage; a file nobody references is an orphan.
    const lonely = `${user.id}/posts/${Date.now()}_lonely.png`;
    await bucket().upload(lonely, png());
    const again = await service().rpc("storage_orphans" as never, { _min_age: "0 seconds", _limit: 5000 } as never);
    expect(((again.data as Array<{ name: string }>) || []).map((r) => r.name)).toContain(lonely);
    expect(Array.isArray(names)).toBe(true);
  });
});
