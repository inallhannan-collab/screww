/**
 * Returns `target` only if it is a same-site absolute path (e.g. "/feed?post=1"),
 * otherwise `fallback`. Blocks open redirects such as "//evil.com", "/\evil.com",
 * "https://evil.com", "javascript:..." and paths containing control characters
 * (react-router <7.18.3 normalises some of these into cross-origin URLs).
 */
const FORBIDDEN_CHARS = /[\u0000-\u001f\u007f\\]/; // eslint-disable-line no-control-regex

export function safeRedirectPath(target: string | null | undefined, fallback = "/"): string {
  if (!target || typeof target !== "string") return fallback;
  if (FORBIDDEN_CHARS.test(target)) return fallback;
  if (!target.startsWith("/") || target.startsWith("//")) return fallback;
  if (target.toLowerCase().includes("/auth")) return fallback;
  try {
    const u = new URL(target, "https://screww.invalid");
    if (u.origin !== "https://screww.invalid") return fallback;
    return u.pathname + u.search + u.hash;
  } catch {
    return fallback;
  }
}
