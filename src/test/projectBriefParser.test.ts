import { describe, it, expect } from "vitest";
import { parseJobBrief } from "@/lib/projectBriefParser";

const PHOTO = "https://abc.supabase.co/storage/v1/object/public/contractor-uploads/briefs/1.jpg";
const viewer = (origin: string) => `${origin}/projects?viewPhoto=${encodeURIComponent(PHOTO)}`;

describe("parseJobBrief photos", () => {
  it("reads a photo-viewer link as the photo it points to, not as a second image", () => {
    const description = `Need a new kitchen.\n• Attached Drawings & Photos: [📷 View Photo 1](${viewer("https://screww.in")})`;
    const brief = parseJobBrief({ description });
    expect(brief.images).toEqual([PHOTO]);
  });

  it("does not list a photo twice when it is also in the brief metadata", () => {
    const description = `Kitchen\n[📷 View Photo 1](${viewer("https://screww.in")})\n<!-- BRIEF_META: {"images":["${PHOTO}"]} -->`;
    expect(parseJobBrief({ description }).images).toEqual([PHOTO]);
  });

  it("repairs links that an older app build saved with its own https://localhost address", () => {
    const description = `Painting\n[📷 View Photo 1](${viewer("https://localhost")})`;
    const brief = parseJobBrief({ description });
    expect(brief.images).toEqual([PHOTO]);
    expect(JSON.stringify(brief)).not.toContain("localhost");
  });

  it("still finds plain image links", () => {
    expect(parseJobBrief({ description: "see https://example.com/a.png please" }).images).toEqual(["https://example.com/a.png"]);
  });
});
