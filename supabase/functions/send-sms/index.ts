/**
 * Supabase Auth "Send SMS" hook -> Fast2SMS.
 *
 * Supabase Auth generates, stores and checks every 6-digit code (sign-up, sign-in, password reset)
 * and calls this function only to DELIVER one. Configure it in Dashboard -> Authentication -> Hooks ->
 * Send SMS (HTTPS) with this function's URL; deploy it with --no-verify-jwt. The request is
 * authenticated by its Standard Webhooks signature (SEND_SMS_HOOK_SECRET), not by a JWT.
 *
 * Secrets: SEND_SMS_HOOK_SECRET ("v1,whsec_..."), FAST2SMS_API_KEY.
 * DLT route (optional; without these Fast2SMS's generic OTP route is used): FAST2SMS_SENDER_ID,
 * FAST2SMS_TEMPLATE_ID (Fast2SMS "Message ID"), FAST2SMS_ENTITY_ID, FAST2SMS_CHAIN_ID.
 * Optional: SMS_PER_NUMBER_DAILY (default 10), SMS_DAILY_LIMIT (default 300). These caps protect the
 * Fast2SMS wallet from SMS pumping on top of Supabase's own limits (one code per number per 60 s,
 * "SMS sent per hour") and the Turnstile captcha.
 *
 * The code and the full number are never logged.
 */
import { Webhook } from "npm:standardwebhooks@1.0.0";
import { adminClient } from "../_shared/supabase.ts";
import { type DltTemplate, indianMobileFromE164, sendOtpViaFast2Sms } from "../_shared/fast2sms.ts";

function reply(status: number, body: unknown): Response {
  // Supabase Auth requires a JSON content type on every hook response, errors included.
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/**
 * An error Supabase Auth passes on to the app: { error: { http_code, message } } sent with HTTP 200.
 * (Auth replaces the message of any non-2xx hook response with a generic "unexpected status" error,
 * so the user would never see why the SMS was not sent.)
 */
function hookError(httpCode: number, message: string): Response {
  return reply(200, { error: { http_code: httpCode, message } });
}

function intFromEnv(name: string, fallback: number): number {
  const n = Number.parseInt(Deno.env.get(name) ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function dltFromEnv(): DltTemplate | null {
  const senderId = (Deno.env.get("FAST2SMS_SENDER_ID") ?? "").trim();
  const templateId = (Deno.env.get("FAST2SMS_TEMPLATE_ID") ?? "").trim();
  if (!senderId || !templateId) return null;
  return {
    senderId,
    templateId,
    entityId: (Deno.env.get("FAST2SMS_ENTITY_ID") ?? "").trim() || undefined,
    chainId: (Deno.env.get("FAST2SMS_CHAIN_ID") ?? "").trim() || undefined,
  };
}

/** true = allowed, false = over the limit, null = limiter unavailable. */
async function withinLimit(bucket: string, max: number): Promise<boolean | null> {
  const { data, error } = await adminClient().rpc("auth_rate_limit_hit", {
    _bucket: bucket,
    _window_seconds: 86400,
    _max: max,
  });
  if (error) {
    console.error("[send-sms] rate limiter failed:", error.message);
    return null;
  }
  return data === true;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405, { error: { http_code: 405, message: "Method not allowed." } });

  const secret = Deno.env.get("SEND_SMS_HOOK_SECRET") ?? "";
  if (!secret) {
    console.error("[send-sms] SEND_SMS_HOOK_SECRET is not set");
    return hookError(500, "SMS sending is not configured.");
  }

  const payload = await req.text();
  if (payload.length > 20_000) return reply(413, { error: { http_code: 413, message: "Invalid request." } });

  let input: { user?: { phone?: unknown }; sms?: { otp?: unknown } };
  try {
    input = new Webhook(secret.replace(/^v1,whsec_/, "")).verify(payload, Object.fromEntries(req.headers)) as typeof input;
  } catch {
    // Not from Supabase Auth: a real 401, nothing to show a user.
    return reply(401, { error: { http_code: 401, message: "Invalid signature." } });
  }

  const mobile = indianMobileFromE164(input.user?.phone);
  const otp = typeof input.sms?.otp === "string" ? input.sms.otp : "";
  if (!mobile) return hookError(400, "Please use an Indian mobile number (+91).");
  if (!/^\d{6}$/.test(otp)) return hookError(400, "Invalid request.");

  const apiKey = Deno.env.get("FAST2SMS_API_KEY") ?? "";
  if (!apiKey) {
    console.error("[send-sms] FAST2SMS_API_KEY is not set");
    return hookError(500, "SMS sending is not configured.");
  }

  // Fail closed: when the limiter is unavailable, do not spend SMS credit.
  const perNumber = await withinLimit(`sms:to:${mobile}`, intFromEnv("SMS_PER_NUMBER_DAILY", 10));
  if (perNumber === null) return hookError(500, "Could not send the SMS. Please try again in a minute.");
  if (!perNumber) return hookError(429, "Too many codes were sent to this number today. Please try again tomorrow.");
  const daily = await withinLimit("sms:all", intFromEnv("SMS_DAILY_LIMIT", 300));
  if (daily === null) return hookError(500, "Could not send the SMS. Please try again in a minute.");
  if (!daily) {
    console.error("[send-sms] daily SMS limit reached");
    // 429, not 503: browsers' Supabase client reports any 502/503/504 as a network failure.
    return hookError(429, "SMS codes are temporarily unavailable. Please try again later.");
  }

  const result = await sendOtpViaFast2Sms({ apiKey, mobile, otp, dlt: dltFromEnv() });
  if (!result.ok) {
    console.error(`[send-sms] Fast2SMS did not accept the message (number ending ${mobile.slice(-2)}): ${result.detail}`);
    if (result.providerCode === 427) {
      return hookError(400, "This number is on DND, so the code cannot be delivered. Please check your SMS settings.");
    }
    return hookError(500, "Could not send the SMS. Please try again in a minute.");
  }
  return reply(200, {});
});
