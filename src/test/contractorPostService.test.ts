import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  read: vi.fn(),
  write: vi.fn(),
  update: vi.fn(),
  filter: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: mocks.read }) }),
      update: (value: unknown) => {
        mocks.update(value);
        const query = {
          eq: (column: string, value: string) => {
            mocks.filter(column, value);
            return query;
          },
          select: () => ({ maybeSingle: mocks.write }),
        };
        return query;
      },
    }),
  },
}));

import { deleteContractorPost, publishContractorPost } from "@/services/contractorPostService";

describe("publishing contractor posts", () => {
  const post = { id: "new", content: "Work update" };
  const updatedAt = "2026-01-01T00:00:00.000Z";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("deleting contractor posts", () => {
    const updatedAt = "2026-01-01T00:00:00.000Z";

    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("removes only the requested post from the latest profile data", async () => {
      mocks.read.mockResolvedValue({
        data: { id: "profile", reference_contacts: { website: "example.com", social_posts: [{ id: "target" }, { id: "keep" }] }, updated_at: updatedAt },
        error: null,
      });
      mocks.write.mockResolvedValue({
        data: { id: "profile", reference_contacts: { website: "example.com", social_posts: [{ id: "keep" }] } },
        error: null,
      });

      await expect(deleteContractorPost("user", "profile", "target")).resolves.toEqual({
        contractorId: "profile", posts: [{ id: "keep" }],
      });
      expect(mocks.update).toHaveBeenCalledWith({
        reference_contacts: { website: "example.com", social_posts: [{ id: "keep" }] },
        updated_at: expect.any(String),
      });
      expect(mocks.filter).toHaveBeenCalledWith("updated_at", updatedAt);
    });

    it("rejects deletion from another profile and unconfirmed writes", async () => {
      mocks.read.mockResolvedValue({
        data: { id: "profile", reference_contacts: { social_posts: [{ id: "target" }] }, updated_at: updatedAt },
        error: null,
      });
      await expect(deleteContractorPost("user", "other", "target")).rejects.toThrow("own profile");
      expect(mocks.update).not.toHaveBeenCalled();

      mocks.write.mockResolvedValue({
        data: { id: "profile", reference_contacts: { social_posts: [{ id: "target" }] } },
        error: null,
      });
      await expect(deleteContractorPost("user", "profile", "target")).rejects.toThrow("Could not confirm");
    });
  });

  it("preserves profile data and existing posts, and returns the confirmed server copy", async () => {
    const refs = { website: "example.com", social_posts: [{ id: "old" }] };
    const posts = [{ ...post, contractorId: "profile" }, { id: "old" }];
    mocks.read.mockResolvedValue({ data: { id: "profile", reference_contacts: refs, updated_at: updatedAt }, error: null });
    mocks.write.mockResolvedValue({ data: { id: "profile", reference_contacts: { ...refs, social_posts: posts } }, error: null });

    await expect(publishContractorPost("user", post)).resolves.toEqual({ contractorId: "profile", posts });
    expect(mocks.update).toHaveBeenCalledWith({
      reference_contacts: { website: "example.com", social_posts: posts },
      updated_at: expect.any(String),
    });
  });

  it("does not overwrite existing data when loading the profile fails", async () => {
    mocks.read.mockResolvedValue({ data: null, error: { message: "offline" } });
    await expect(publishContractorPost("user", post)).rejects.toThrow("Could not load your posts");
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("rejects a failed or unconfirmed write", async () => {
    mocks.read.mockResolvedValue({ data: { id: "profile", reference_contacts: {}, updated_at: updatedAt }, error: null });
    mocks.write.mockResolvedValueOnce({ data: null, error: { message: "RLS denied" } })
      .mockResolvedValue({ data: null, error: null });
    await expect(publishContractorPost("user", post)).rejects.toThrow("Could not confirm");
    await expect(publishContractorPost("user", post)).rejects.toThrow("Could not confirm");
  });

  it("does not replace unexpected existing profile data", async () => {
    mocks.read.mockResolvedValue({ data: { id: "profile", reference_contacts: { social_posts: "invalid" }, updated_at: updatedAt }, error: null });
    await expect(publishContractorPost("user", post)).rejects.toThrow("existing posts");
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("re-reads posts when another publish changes the profile first", async () => {
    const newPosts = [{ ...post, contractorId: "profile" }, { id: "other" }];
    mocks.read
      .mockResolvedValueOnce({ data: { id: "profile", reference_contacts: {}, updated_at: updatedAt }, error: null })
      .mockResolvedValueOnce({ data: { id: "profile", reference_contacts: { social_posts: [{ id: "other" }] }, updated_at: "2026-01-01T00:00:01.000Z" }, error: null });
    mocks.write
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: { id: "profile", reference_contacts: { social_posts: newPosts } }, error: null });

    await expect(publishContractorPost("user", post)).resolves.toEqual({ contractorId: "profile", posts: newPosts });
    expect(mocks.update).toHaveBeenLastCalledWith({
      reference_contacts: { social_posts: newPosts },
      updated_at: expect.any(String),
    });
    expect(mocks.filter).toHaveBeenCalledWith("updated_at", updatedAt);
    expect(mocks.filter).toHaveBeenCalledWith("updated_at", "2026-01-01T00:00:01.000Z");
  });
});
