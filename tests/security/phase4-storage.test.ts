/**
 * Phase 4: storage buckets.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { anon, service, createUser, makeAdmin, enabled, type TestUser } from "./helpers";

const png = () => new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" });

describe.skipIf(!enabled)("phase 4 — storage", () => {
  let alice: TestUser;
  let bob: TestUser;

  beforeAll(async () => {
    alice = await createUser("homeowner");
    bob = await createUser("contractor");
  });

  describe("contractor-uploads", () => {
    it("users can upload into their own folder only", async () => {
      expect((await alice.client.storage.from("contractor-uploads").upload(`${alice.id}/avatars/a-${Date.now()}.png`, png())).error).toBeNull();
      expect((await alice.client.storage.from("contractor-uploads").upload(`${bob.id}/avatars/x-${Date.now()}.png`, png())).error).not.toBeNull();
      expect((await alice.client.storage.from("contractor-uploads").upload(`posts/${bob.id}/x-${Date.now()}.png`, png())).error).not.toBeNull();
      expect((await anon().storage.from("contractor-uploads").upload(`${alice.id}/x-${Date.now()}.png`, png())).error).not.toBeNull();
    });

    it("cannot delete or overwrite someone else's file; can delete own", async () => {
      const path = `${bob.id}/posts/p-${Date.now()}.png`;
      expect((await bob.client.storage.from("contractor-uploads").upload(path, png())).error).toBeNull();
      await alice.client.storage.from("contractor-uploads").remove([path]);
      expect(
        (await alice.client.storage.from("contractor-uploads").upload(path, png(), { upsert: true })).error
      ).not.toBeNull();
      const before = await service().storage.from("contractor-uploads").list(`${bob.id}/posts`);
      expect(before.data!.some((f) => path.endsWith(f.name))).toBe(true);
      await bob.client.storage.from("contractor-uploads").remove([path]);
      const after = await service().storage.from("contractor-uploads").list(`${bob.id}/posts`);
      expect(after.data!.some((f) => path.endsWith(f.name))).toBe(false);
    });

    it("cannot list other users' files", async () => {
      await bob.client.storage.from("contractor-uploads").upload(`${bob.id}/banners/b-${Date.now()}.png`, png());
      const { data } = await alice.client.storage.from("contractor-uploads").list(`${bob.id}/banners`);
      expect(data || []).toEqual([]);
      const anonList = await anon().storage.from("contractor-uploads").list(`${bob.id}/banners`);
      expect(anonList.data || []).toEqual([]);
    });

    it("rejects disallowed file types (e.g. SVG / HTML)", async () => {
      const svg = new Blob(["<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"], { type: "image/svg+xml" });
      expect((await alice.client.storage.from("contractor-uploads").upload(`${alice.id}/x-${Date.now()}.svg`, svg)).error).not.toBeNull();
      const html = new Blob(["<script>alert(1)</script>"], { type: "text/html" });
      expect((await alice.client.storage.from("contractor-uploads").upload(`${alice.id}/x-${Date.now()}.html`, html)).error).not.toBeNull();
    });
  });

  describe("kyc-docs (private)", () => {
    let docPath: string;
    beforeAll(async () => {
      docPath = `${bob.id}/govt-id/${Date.now()}.png`;
      const { error } = await bob.client.storage.from("kyc-docs").upload(docPath, png());
      if (error) throw error;
    });

    it("is not public", async () => {
      const { data: bucket } = await service().storage.getBucket("kyc-docs");
      expect(bucket?.public).toBe(false);
      const url = anon().storage.from("kyc-docs").getPublicUrl(docPath).data.publicUrl;
      const res = await fetch(url);
      expect(res.ok).toBe(false);
    });

    it("owner can create a signed URL; other users and anon cannot", async () => {
      expect((await bob.client.storage.from("kyc-docs").createSignedUrl(docPath, 60)).error).toBeNull();
      expect((await alice.client.storage.from("kyc-docs").createSignedUrl(docPath, 60)).error).not.toBeNull();
      expect((await anon().storage.from("kyc-docs").createSignedUrl(docPath, 60)).error).not.toBeNull();
      expect((await alice.client.storage.from("kyc-docs").download(docPath)).error).not.toBeNull();
    });

    it("users cannot upload into someone else's KYC folder", async () => {
      expect((await alice.client.storage.from("kyc-docs").upload(`${bob.id}/govt-id/fake.png`, png())).error).not.toBeNull();
    });

    it("admins can read KYC documents", async () => {
      const admin = await createUser("homeowner");
      await makeAdmin(admin);
      expect((await admin.client.storage.from("kyc-docs").createSignedUrl(docPath, 60)).error).toBeNull();
    });
  });
});
