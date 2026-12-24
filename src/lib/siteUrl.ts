import { Capacitor } from "@capacitor/core";

/** The public web address of Screww. Links that leave the app must point here. */
export const PUBLIC_SITE_ORIGIN = "https://screww.in";

/**
 * The address to put in links people copy, share or store (post links, profile links, photo links).
 * On the web that is the address the page is served from. Inside the Android app the page is served
 * from https://localhost, which means nothing to anyone else, so the public site is used instead.
 */
export function publicOrigin(): string {
  if (typeof window === "undefined") return PUBLIC_SITE_ORIGIN;
  const origin = window.location?.origin;
  if (!origin || origin === "null" || Capacitor.isNativePlatform()) return PUBLIC_SITE_ORIGIN;
  return origin;
}

/**
 * The in-app path (with query) for a link stored on a notification, or null when it does not point
 * into Screww. Relative paths and links on our own addresses are accepted; anything else (another
 * site, "javascript:", "//host") is refused, so a notification can never send someone elsewhere.
 */
export function inAppPath(link: unknown): string | null {
  if (typeof link !== "string") return null;
  const value = link.trim();
  if (!value || value.length > 500 || /\s/.test(value)) return null;
  if (/^\/(?![/\\])/.test(value)) return value;
  try {
    const url = new URL(value);
    const own = new Set(["screww.in", "www.screww.in"]);
    if (typeof window !== "undefined" && window.location?.hostname) own.add(window.location.hostname);
    if ((url.protocol === "https:" || url.protocol === "http:") && own.has(url.hostname)) {
      return `${url.pathname}${url.search}${url.hash}`;
    }
  } catch {
    /* not a URL */
  }
  return null;
}

/**
 * Brief photo links saved by older app builds point at https://localhost/projects?viewPhoto=…, which
 * only works inside the app that wrote them. Rewrites them to the public site.
 */
export function fixLegacyViewerLinks(text: string): string {
  return text.replace(/https?:\/\/localhost(?::\d+)?\/projects\?viewPhoto=/g, `${PUBLIC_SITE_ORIGIN}/projects?viewPhoto=`);
}
