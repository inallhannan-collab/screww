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
