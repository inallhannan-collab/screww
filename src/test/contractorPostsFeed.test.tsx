import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  publish: vi.fn(),
  remove: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  notification: vi.fn(),
  remotePosts: [] as unknown[],
}));

const post = {
  id: "post-1",
  contractorId: "profile",
  contractorName: "Example Builders",
  trade: "Builder",
  content: "Existing post",
  createdAt: "2026-01-01T00:00:00.000Z",
  likesCount: 0,
  comments: [],
};

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "user" } }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        or: () => ({
          maybeSingle: async () => ({
            data: { id: "profile", user_id: "user", reference_contacts: { social_posts: mocks.remotePosts } },
            error: null,
          }),
        }),
      }),
    }),
    channel: () => {
      const channel = { on: () => channel, subscribe: () => channel };
      return channel;
    },
    removeChannel: vi.fn(),
  },
}));
vi.mock("@/services/contractorPostService", () => ({
  publishContractorPost: mocks.publish,
  deleteContractorPost: mocks.remove,
}));
vi.mock("@/services/notificationService", () => ({ createNotification: mocks.notification }));
vi.mock("@/services/feedRealtimeService", () => ({
  broadcastFeedInteraction: vi.fn(),
  subscribeToLiveFeedInteractions: () => vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error, info: vi.fn() } }));

import { ContractorPostsFeed } from "@/components/ContractorPostsFeed";

describe("contractor profile posts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.remotePosts = [post];
  });
  afterEach(cleanup);

  it("keeps a failed publishing draft and does not announce success", async () => {
    mocks.publish.mockRejectedValue(new Error("Could not confirm publishing."));
    render(<ContractorPostsFeed contractorId="profile" contractorName="Example Builders" trade="Builder" isOwnProfile />);
    const input = screen.getByPlaceholderText(/Share an update/);
    fireEvent.change(input, { target: { value: "New work" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Post" }));

    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Could not confirm publishing."));
    expect(input).toHaveValue("New work");
    expect(mocks.success).not.toHaveBeenCalled();
    expect(mocks.notification).not.toHaveBeenCalled();
  });

  it("keeps a post visible when deletion is not confirmed", async () => {
    mocks.remove.mockRejectedValue(new Error("Could not confirm deletion."));
    render(<ContractorPostsFeed contractorId="profile" contractorName="Example Builders" trade="Builder" isOwnProfile />);
    fireEvent.click(await screen.findByTitle("Delete post"));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Delete" }));

    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Could not confirm deletion."));
    expect(screen.getByText("Existing post")).toBeInTheDocument();
    expect(mocks.success).not.toHaveBeenCalled();
  });

  it("removes a confirmed deletion from the screen and both local caches", async () => {
    mocks.remove.mockImplementation(async () => {
      mocks.remotePosts = [];
      return { contractorId: "profile", posts: [] };
    });
    render(<ContractorPostsFeed contractorId="profile" contractorName="Example Builders" trade="Builder" isOwnProfile />);
    fireEvent.click(await screen.findByTitle("Delete post"));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Delete" }));

    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith("Post removed."));
    await waitFor(() => expect(screen.queryByText("Existing post")).not.toBeInTheDocument());
    expect(JSON.parse(localStorage.getItem("screww_contractor_posts_user") || "null")).toEqual([]);
    expect([null, "[]"]).toContain(localStorage.getItem("screww_contractor_posts_profile"));
  });
});
