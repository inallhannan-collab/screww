import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  publish: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  notification: vi.fn(),
  user: { id: "user", user_metadata: {} },
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: mocks.user, role: "contractor", openAuthModal: vi.fn() }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: table === "contractor_profiles"
              ? { id: "profile", user_id: "user", business_name: "Example Builders", category: "builder" }
              : { full_name: "Example Builders" },
            error: null,
          }),
        }),
      }),
    }),
  },
}));
vi.mock("@/services/contractorPostService", () => ({ publishContractorPost: mocks.publish }));
vi.mock("@/services/notificationService", () => ({ createNotification: mocks.notification }));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error, info: vi.fn() } }));

import { FeedPostComposer } from "@/components/FeedPostComposer";

describe("contractor post composer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.notification.mockResolvedValue(undefined);
  });
  afterEach(cleanup);

  async function openDraft() {
    render(<FeedPostComposer />);
    fireEvent.click(await screen.findByText(/Start a post/));
    const input = screen.getByPlaceholderText(/What project are you working on/);
    fireEvent.change(input, { target: { value: "New work" } });
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    return input;
  }

  it("keeps the draft and does not announce a rejected post", async () => {
    mocks.publish.mockRejectedValue(new Error("Could not load your posts."));
    const input = await openDraft();
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Could not load your posts."));
    expect(input).toHaveValue("New work");
    expect(mocks.success).not.toHaveBeenCalled();
    expect(mocks.notification).not.toHaveBeenCalled();
    expect(localStorage.getItem("screww_contractor_posts_user")).toBeNull();
  });

  it("announces and caches a confirmed post", async () => {
    mocks.publish.mockResolvedValue({ contractorId: "profile", posts: [{ id: "saved" }] });
    await openDraft();
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith("Post published live to the Screww Feed!"));
    expect(JSON.parse(localStorage.getItem("screww_contractor_posts_user") || "null")).toEqual([{ id: "saved" }]);
    expect(mocks.notification).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByPlaceholderText(/What project are you working on/)).not.toBeInTheDocument());
  });
});
