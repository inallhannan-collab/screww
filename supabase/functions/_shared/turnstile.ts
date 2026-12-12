import { HttpError } from "./http.ts";

/**
 * Verifies a Cloudflare Turnstile token (free). Required in production: if TURNSTILE_SECRET_KEY is not
 * set the call fails closed, unless ALLOW_NO_CAPTCHA=true (local development and CI only).
 */
export async function verifyTurnstile(token: unknown, ip: string): Promise<void> {
  const secret = Deno.env.get("TURNSTILE_SECRET_KEY");
  if (!secret) {
    if (Deno.env.get("ALLOW_NO_CAPTCHA") === "true") return;
    console.error("[edge] TURNSTILE_SECRET_KEY is not set");
    throw new HttpError(503, "Service is not configured.", "not_configured");
  }
  if (typeof token !== "string" || token.length < 10 || token.length > 4096) {
    throw new HttpError(400, "Please complete the security check.", "captcha_required");
  }
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  if (ip && ip !== "unknown") form.append("remoteip", ip);

  let ok = false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    const data = (await res.json()) as { success?: boolean };
    ok = data.success === true;
  } catch (e) {
    console.error("[edge] turnstile verify failed:", e instanceof Error ? e.message : String(e));
    throw new HttpError(503, "Security check unavailable. Please try again.", "captcha_unavailable");
  }
  if (!ok) throw new HttpError(400, "Security check failed. Please try again.", "captcha_failed");
}
