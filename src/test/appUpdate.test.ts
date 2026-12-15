import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isChunkLoadError } from "@/lib/appUpdate";

describe("isChunkLoadError", () => {
  it("recognises a missing page file in each browser", () => {
    // Chrome / Android WebView
    expect(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: https://screww.in/assets/Feed-abc.js"))).toBe(true);
    // Firefox
    expect(isChunkLoadError(new TypeError("error loading dynamically imported module"))).toBe(true);
    // Safari
    expect(isChunkLoadError(new TypeError("Importing a module script failed."))).toBe(true);
    // Vite CSS preload
    expect(isChunkLoadError(new Error("Unable to preload CSS for /assets/index-abc.css"))).toBe(true);
    // HTML served where a script was expected
    expect(isChunkLoadError("Expected a JavaScript module script but the server responded with a MIME type of \"text/html\"")).toBe(true);
  });

  it("does not mistake other errors for a new version", () => {
    expect(isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'map')"))).toBe(false);
    expect(isChunkLoadError(new Error("Failed to fetch"))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });
});

describe("reloadForNewVersion", () => {
  const reload = vi.fn();
  const realLocation = window.location;
  // A fresh module per test = a freshly loaded page (the "reload under way" flag starts unset).
  const freshPage = async () => {
    vi.resetModules();
    return (await import("@/lib/appUpdate")).reloadForNewVersion;
  };

  beforeEach(() => {
    sessionStorage.clear();
    reload.mockReset();
    Object.defineProperty(window, "location", { configurable: true, value: { ...realLocation, reload } });
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  });

  afterEach(() => {
    Object.defineProperty(window, "location", { configurable: true, value: realLocation });
    vi.restoreAllMocks();
  });

  it("reloads once per page, however many parts of the app ask", async () => {
    const reloadNow = await freshPage();
    expect(reloadNow()).toBe(true);
    expect(reloadNow()).toBe(true); // already under way
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload again within 30 s after the reload (no loop during an outage)", async () => {
    (await freshPage())();
    const afterReload = await freshPage();
    expect(afterReload()).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloads again after 30 s", async () => {
    sessionStorage.setItem("screww_new_version_reload_at", String(Date.now() - 31_000));
    expect((await freshPage())()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload while offline", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect((await freshPage())()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
