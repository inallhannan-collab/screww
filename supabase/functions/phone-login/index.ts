/**
 * POST /functions/v1/phone-login   { phone, password, captcha_token }
 *
 * Phone + password sign-in without SMS (SMS OTP is not free). Only phones that were proven by SMS in
 * the past are usable: the legacy "<phone>@screww.in" accounts and rows in public.verified_phones.
 * New accounts sign in with email (password or 6-digit code) or Google.
 *
 * - The phone -> email mapping never leaves the server. The answer is a session or one generic error,
 *   so the endpoint does not reveal whether a number is registered.
 * - Turnstile is verified here (the sign-in below uses the service-role key, which GoTrue exempts
 *   from its own captcha check).
 * - Rate limits (Postgres): 30 attempts / IP / 15 min, 10 / phone / 15 min.
 */
import { clientIp, HttpError, postHandler } from "../_shared/http.ts";
import { adminClient, rateLimit, signInClient } from "../_shared/supabase.ts";
import { verifyTurnstile } from "../_shared/turnstile.ts";

const GENERIC = "Incorrect mobile number or password.";

export function normalizeIndianMobile(input: unknown): string | null {
  if (typeof input !== "string" && typeof input !== "number") return null;
  const digits = String(input).replace(/\D/g, "");
  const ten = digits.length > 10 ? digits.slice(-10) : digits;
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
}

Deno.serve(
  postHandler(async (body, req) => {
    const ip = clientIp(req);
    const phone = normalizeIndianMobile(body.phone);
    const password = typeof body.password === "string" ? body.password : "";

    await verifyTurnstile(body.captcha_token, ip);
    await rateLimit(`login:ip:${ip}`, 15 * 60, 30, "Too many sign-in attempts. Please try again later.");
    if (!phone || !password || password.length > 200) throw new HttpError(401, GENERIC, "invalid_credentials");
    await rateLimit(`login:phone:${phone}`, 15 * 60, 10, "Too many sign-in attempts for this number. Please try again later.");

    const { data: accounts, error } = await adminClient().rpc("auth_find_accounts_by_phone", { _phone: phone });
    if (error) {
      console.error("[phone-login] lookup failed:", error.message);
      throw new HttpError(500, "Something went wrong. Please try again.", "server_error");
    }
    const emails = Array.from(
      new Set(((accounts ?? []) as { email: string | null }[]).map((a) => (a.email ?? "").toLowerCase()).filter(Boolean)),
    ).slice(0, 3);

    for (const email of emails) {
      const { data, error: signInError } = await signInClient().auth.signInWithPassword({ email, password });
      if (!signInError && data.session) {
        return {
          body: { access_token: data.session.access_token, refresh_token: data.session.refresh_token },
        };
      }
    }
    throw new HttpError(401, GENERIC, "invalid_credentials");
  }),
);
