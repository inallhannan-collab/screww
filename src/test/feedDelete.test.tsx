import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { FeedPost } from "@/pages/Feed";

const mocks = vi.hoisted(() => ({
  remove: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
  user: { id: "user" },
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: mocks.user, openAuthModal: vi.fn() }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/services/contractorPostService", () => ({ deleteContractorPost: mocks.remove }));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error, info: vi.fn() } }));

import { FeedPostCard } from "@/pages/Feed";

const post: FeedPost = {
  id: "target", contractorId: "profile", contractorUserId: "user",
  contractorName: "Example Builders", contractorAvatar: "", isVerified: false,
  trade: "Builder", experience: "", location: "", timeAgo: "",
  content: "Test post", projectTag: "", media: [], likesCount: 0,
  commentsCount: 0, sharesCount: 0, comments: [],
};

describe("feed post deletion", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.stubGlobal("IntersectionObserver", class {
      observe() {}
      disconnect() {}
    });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  function renderCard(item = post) {
    const onDeletePost = vi.fn();
    render(<MemoryRouter><FeedPostCard post={item} onOpenLightbox={vi.fn()} onDeletePost={onDeletePost} /></MemoryRouter>);
    return onDeletePost;
  }

  it("does not offer deletion on another contractor's post", () => {
    renderCard({ ...post, contractorUserId: "other" });
    expect(screen.queryByRole("button", { name: "Delete post" })).not.toBeInTheDocument();
  });

  it("keeps the post when deletion fails", async () => {
    mocks.remove.mockRejectedValue(new Error("Could not confirm deletion."));
    const onDeletePost = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Delete post" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Delete" }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Could not confirm deletion."));
    expect(onDeletePost).not.toHaveBeenCalled();
  });

  it("removes a confirmed post from the feed and cached lists", async () => {
    mocks.remove.mockResolvedValue({ contractorId: "profile", posts: [{ id: "keep" }] });
    localStorage.setItem("screww_feed_contractor_posts", JSON.stringify([{ id: "target" }, { id: "keep" }]));
    const onDeletePost = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Delete post" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Delete" }));
    await waitFor(() => expect(onDeletePost).toHaveBeenCalledWith("target"));
    expect(mocks.remove).toHaveBeenCalledWith("user", "profile", "target");
    expect(JSON.parse(localStorage.getItem("screww_feed_contractor_posts") || "null")).toEqual([{ id: "keep" }]);
    expect(mocks.success).toHaveBeenCalledWith("Post removed.");
  });
});
