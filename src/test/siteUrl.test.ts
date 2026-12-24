import { describe, it, expect, vi, afterEach } from "vitest";

afterEach(() => {
  vi.resetModules();
  vi.doUnmock("@capacitor/core");
});

async function load(native: boolean) {
  vi.doMock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => native } }));
  return import("@/lib/siteUrl");
}

describe("publicOrigin", () => {
  it("uses the address the page is served from on the web", async () => {
    const { publicOrigin } = await load(false);
    expect(publicOrigin()).toBe(window.location.origin);
  });

  it("uses the public site inside the Android app, whose own address is https://localhost", async () => {
    const { publicOrigin, PUBLIC_SITE_ORIGIN } = await load(true);
    expect(publicOrigin()).toBe(PUBLIC_SITE_ORIGIN);
    expect(PUBLIC_SITE_ORIGIN).toBe("https://screww.in");
  });
});

describe("fixLegacyViewerLinks", () => {
  it("rewrites photo links that older app builds saved with a localhost address", async () => {
    const { fixLegacyViewerLinks } = await load(false);
    const text = "[📷 View Photo 1](https://localhost/projects?viewPhoto=https%3A%2F%2Fx.supabase.co%2Fa.jpg) | http://localhost:8080/projects?viewPhoto=b";
    expect(fixLegacyViewerLinks(text)).toBe(
      "[📷 View Photo 1](https://screww.in/projects?viewPhoto=https%3A%2F%2Fx.supabase.co%2Fa.jpg) | https://screww.in/projects?viewPhoto=b",
    );
  });

  it("leaves other text and real links alone", async () => {
    const { fixLegacyViewerLinks } = await load(false);
    const text = "see https://screww.in/projects?viewPhoto=a and https://example.com/localhost/projects";
    expect(fixLegacyViewerLinks(text)).toBe(text);
  });
});

describe("inAppPath (links stored on notifications)", () => {
  it("accepts in-app paths, with their query", async () => {
    const { inAppPath } = await load(false);
    expect(inAppPath("/feed")).toBe("/feed");
    expect(inAppPath("/contractor-dashboard?tab=reviews")).toBe("/contractor-dashboard?tab=reviews");
    expect(inAppPath("/feed?post=abc")).toBe("/feed?post=abc");
  });

  it("turns a link on our own address into its path", async () => {
    const { inAppPath } = await load(false);
    expect(inAppPath("https://screww.in/feed?post=abc")).toBe("/feed?post=abc");
    expect(inAppPath("https://www.screww.in/contractor/123")).toBe("/contractor/123");
  });

  it("refuses everything that would leave Screww or run code", async () => {
    const { inAppPath } = await load(false);
    for (const bad of [
      "https://evil.example/feed",
      "//evil.example/feed",
      "/\\evil.example",
      "javascript:alert(1)",
      "data:text/html,hi",
      "feed",
      "",
      "   ",
      "/has space",
      null,
      undefined,
      42,
    ]) {
      expect(inAppPath(bad)).toBeNull();
    }
  });
});
