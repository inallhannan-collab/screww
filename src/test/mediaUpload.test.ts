import { describe, it, expect } from "vitest";
import { isDataUrl, thumbnailUrl } from "@/lib/mediaUpload";

describe("mediaUpload helpers", () => {
  const base = "https://x.supabase.co/storage/v1/object/public/contractor-uploads/u1/posts";

  it("derives the thumbnail URL only for files named by uploadMedia()", () => {
    expect(thumbnailUrl(`${base}/1765432109876_ab12cd34.webp`)).toBe(`${base}/1765432109876_ab12cd34_thumb.webp`);
    expect(thumbnailUrl(`${base}/1765432109876_ab12cd34_thumb.webp`)).toBe(`${base}/1765432109876_ab12cd34_thumb.webp`);
    expect(thumbnailUrl(`${base}/legacy-photo.jpg`)).toBe(`${base}/legacy-photo.jpg`);
    expect(thumbnailUrl("https://images.unsplash.com/photo.webp")).toBe("https://images.unsplash.com/photo.webp");
    expect(thumbnailUrl("")).toBe("");
  });

  it("spots data URLs", () => {
    expect(isDataUrl("data:image/png;base64,AAA")).toBe(true);
    expect(isDataUrl(" DATA:image/png;base64,AAA")).toBe(true);
    expect(isDataUrl(`${base}/a.webp`)).toBe(false);
    expect(isDataUrl(null)).toBe(false);
  });
});
