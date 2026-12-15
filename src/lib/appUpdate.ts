/**
 * A tab opened before a deploy still runs the old code. Its pages are split into files whose names
 * change with every build, and a deploy removes the old files, so opening another page there fails
 * with "Failed to fetch dynamically imported module". Reloading fetches the new index.html (never
 * cached, see netlify.toml) and with it the new files, on the same URL.
 */
import { lazy, type ComponentType } from "react";

const RELOAD_KEY = "screww_new_version_reload_at";
/** At most one automatic reload per 30 s, so a real outage can never cause a reload loop. */
const MIN_RELOAD_INTERVAL_MS = 30_000;

const CHUNK_ERROR =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|ChunkLoadError|Loading (CSS )?chunk [\w-]+ failed|Expected a JavaScript(-or-Wasm)? module script/i;

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const text =
    error instanceof Error ? `${error.name}: ${error.message}` : typeof error === "string" ? error : String(error);
  return CHUNK_ERROR.test(text);
}

let reloading = false;

/**
 * Reloads the page once to pick up the new version. Returns true when a reload is under way
 * (started now or by an earlier call on this page), false when it did not reload.
 */
export function reloadForNewVersion(): boolean {
  if (typeof window === "undefined") return false;
  if (reloading) return true;
  // Offline: the file is missing because there is no network, not because of a new version.
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < MIN_RELOAD_INTERVAL_MS) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    return false;
  }
  reloading = true;
  window.location.reload();
  return true;
}

/** React.lazy that reloads into the new version when the page's file is gone after a deploy. */
export function lazyWithReload<T extends ComponentType<any>>(factory: () => Promise<{ default: T }>) {
  return lazy(() =>
    factory().catch((error: unknown) => {
      // While the reload happens, keep showing the loading screen instead of an error.
      if (isChunkLoadError(error) && reloadForNewVersion()) return new Promise<{ default: T }>(() => {});
      throw error;
    })
  );
}

/**
 * Call once at start-up: Vite reports a failed load of any split file (pages, plugins) through this
 * event. The event is not cancelled: cancelling makes the import resolve to nothing, which crashes
 * the page while it reloads. The error reaches lazyWithReload / the error screen, which see that a
 * reload is already under way and keep showing the loading screen.
 */
export function installNewVersionReload(): void {
  if (typeof window === "undefined") return;
  window.addEventListener("vite:preloadError", () => {
    reloadForNewVersion();
  });
}
