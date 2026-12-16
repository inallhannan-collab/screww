/**
 * Authentication client: Indian mobile number + password, with 6-digit SMS codes. Everything goes
 * through Supabase Auth's phone provider:
 *   - sign-up:         signUp({ phone, password }) -> SMS code -> verifyOtp(type "sms")
 *   - sign-in:         signInWithPassword({ phone, password })
 *   - forgot password: signInWithOtp({ phone, shouldCreateUser: false }) -> SMS code -> new password
 * Supabase Auth creates, stores, rate-limits and checks every code; its Send SMS hook (Edge Function
 * `send-sms`) only delivers it through Fast2SMS. There is no email, Google or custom OTP code here.
 * Cloudflare Turnstile tokens go with every call that Supabase Auth checks for a captcha.
 */
import { supabase } from "@/integrations/supabase/client";
import { normalizeIndianMobile } from "@/lib/passwordPolicy";

export class AuthApiError extends Error {
  constructor(message: string, public code: string, public status: number) {
    super(message);
  }
}

/** "98765 43210", "+91 98765-43210" … -> "+919876543210" (the E.164 form Supabase Auth expects). */
export function toE164(input: string): string | null {
  const mobile = normalizeIndianMobile(input);
  return mobile ? `+91${mobile}` : null;
}

function requirePhone(input: string): string {
  const phone = toE164(input);
  if (!phone) throw new AuthApiError("Please enter a valid 10-digit mobile number.", "invalid_phone", 400);
  return phone;
}

function requireCode(code: string): string {
  const token = code.replace(/\D/g, "");
  if (token.length !== 6) throw new AuthApiError("Please enter the 6-digit code.", "invalid_code", 400);
  return token;
}

const NETWORK_MESSAGE = "Network error. Please check your connection and try again.";
const GENERIC_MESSAGE = "Something went wrong. Please try again.";
const BUSY_MESSAGE = "The service is busy right now. Please try again in a minute.";
const SMS_FAILED_MESSAGE = "We could not send the SMS right now. Please try again in a minute.";

/** "(ref: …)" on the general messages, so a screenshot tells which error it was. */
const withRef = (message: string, ref: string | number) => `${message} (ref: ${ref})`;

/** True when the request never reached the server (offline, DNS, blocked, CORS, aborted). */
function isNetworkFailure(name: string | undefined, status: number, msg: string): boolean {
  if (/failed to fetch|networkerror|network request failed|load failed|fetch failed|network error/i.test(msg)) return true;
  return name === "AuthRetryableFetchError" && !(status >= 500 && status < 600);
}

/** Maps Supabase Auth errors to messages that are safe and useful to show. */
export function toAuthError(err: unknown): AuthApiError {
  if (err instanceof AuthApiError) return err;
  const e = (err ?? {}) as { message?: string; code?: string; status?: number; name?: string };
  const code = e.code || "";
  const msg = e.message || "";
  const status = typeof e.status === "number" ? e.status : 400;
  const map: Record<string, string> = {
    invalid_credentials: "Incorrect mobile number or password.",
    phone_not_confirmed: "This number is not verified yet. Tap “Send a new code” to finish creating your account.",
    otp_expired: "This code is wrong or has expired. Please check it or request a new one.",
    over_request_rate_limit: "Too many attempts. Please wait a few minutes and try again.",
    captcha_failed: "The security check failed. Please try again.",
    weak_password: "Please choose a stronger password (at least 8 characters with letters and numbers).",
    same_password: "Your new password must be different from the old one.",
    user_already_exists: "An account with this mobile number already exists. Please sign in.",
    phone_exists: "This mobile number is already used by another account.",
    signup_disabled: "New sign-ups are temporarily closed.",
    phone_provider_disabled: "Mobile sign-in is temporarily unavailable. Please try again later.",
    sms_send_failed: withRef("We could not send the SMS. Please try again in a minute.", "sms_send_failed"),
    user_banned: "This account has been suspended. Please contact support.",
    validation_failed: "Please check the details you entered.",
  };
  // Two different limits share this code: one code per number per 60 s ("…only request this after
  // 42 seconds."), and the project's cap on SMS per hour, where waiting a minute does not help.
  if (code === "over_sms_send_rate_limit" || /only request this after|sms rate limit/i.test(msg)) {
    const seconds = /after (\d+) seconds?/i.exec(msg)?.[1];
    return new AuthApiError(
      seconds
        ? `Please wait ${seconds} seconds before asking for another code.`
        : withRef("Too many SMS codes were requested in the last hour. Please try again a little later.", "sms-hourly"),
      "over_sms_send_rate_limit",
      429
    );
  }
  if (map[code]) return new AuthApiError(map[code], code, status);
  if (/invalid login credentials/i.test(msg)) return new AuthApiError(map.invalid_credentials, "invalid_credentials", 400);
  if (/phone not confirmed/i.test(msg)) return new AuthApiError(map.phone_not_confirmed, "phone_not_confirmed", 400);
  if (/captcha/i.test(msg)) return new AuthApiError(map.captcha_failed, "captcha_failed", 400);
  if (/expired|invalid.*(otp|token)/i.test(msg)) return new AuthApiError(map.otp_expired, "otp_expired", 400);
  if (/only request this after|rate limit|too many/i.test(msg)) return new AuthApiError(msg.length < 160 ? msg : map.over_request_rate_limit, "rate_limited", 429);
  // Only a request that never got an answer is a network problem. supabase-js also uses
  // AuthRetryableFetchError for answers with status 502/503/504, which did arrive.
  if (isNetworkFailure(e.name, status, msg)) return new AuthApiError(NETWORK_MESSAGE, "network", 0);
  // Messages from the Send SMS hook ("Please use an Indian mobile number (+91).", daily limits …) are
  // written for users and pass through; Supabase Auth's internal errors do not.
  if (msg && !/hook|unexpected|internal|database|sql|status code|gateway|upstream|<html/i.test(msg) && msg.length < 160) {
    return new AuthApiError(msg, code || "error", status);
  }
  if (/hook/i.test(msg)) return new AuthApiError(withRef(SMS_FAILED_MESSAGE, code || status), code || "sms_send_failed", status);
  return new AuthApiError(withRef(status >= 500 ? BUSY_MESSAGE : GENERIC_MESSAGE, code || status), code || "error", status);
}

// ---------------------------------------------------------------------------------------------
// Sign-in
// ---------------------------------------------------------------------------------------------
export async function signInWithPhonePassword(phone: string, password: string, captchaToken?: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ phone: requirePhone(phone), password, options: { captchaToken } });
  if (error) throw toAuthError(error);
}

// ---------------------------------------------------------------------------------------------
// Sign-up: mobile + password, confirmed by an SMS code
// ---------------------------------------------------------------------------------------------
export interface SignUpInput {
  phone: string;
  password: string;
  fullName: string;
  role: "homeowner" | "contractor";
  category?: string;
  captchaToken?: string;
}

/**
 * Creates the account and texts a 6-digit code. For a number that already has a verified account
 * Supabase answers the same way and sends nothing, so the screen never reveals who is registered.
 * Returns the E.164 number the code was sent to.
 */
export async function signUpWithPhone(input: SignUpInput): Promise<{ phone: string; signedIn: boolean }> {
  const phone = requirePhone(input.phone);
  const { data, error } = await supabase.auth.signUp({
    phone,
    password: input.password,
    options: {
      channel: "sms",
      captchaToken: input.captchaToken,
      data: {
        full_name: input.fullName.trim().slice(0, 120),
        role: input.role,
        ...(input.category ? { category: input.category } : {}),
      },
    },
  });
  if (error) throw toAuthError(error);
  return { phone, signedIn: Boolean(data.session) };
}

export async function resendSignupCode(phone: string, captchaToken?: string): Promise<void> {
  const { error } = await supabase.auth.resend({ type: "sms", phone: requirePhone(phone), options: { captchaToken } });
  if (error) throw toAuthError(error);
}

// ---------------------------------------------------------------------------------------------
// Forgot password: SMS code -> short-lived session -> new password
// ---------------------------------------------------------------------------------------------
/** Texts a code to a registered number. Never creates an account. */
export async function requestPasswordReset(phone: string, captchaToken?: string): Promise<string> {
  const target = requirePhone(phone);
  const { error } = await supabase.auth.signInWithOtp({
    phone: target,
    options: { shouldCreateUser: false, channel: "sms", captchaToken },
  });
  // "Signups not allowed for otp" means there is no such account: answer as if a code was sent, so
  // this screen cannot be used to find out who is registered.
  if (error && !(error.code === "otp_disabled" || /signups? not allowed|user not found/i.test(error.message))) {
    throw toAuthError(error);
  }
  return target;
}

/** Checks an SMS code (sign-up or password reset) and starts the session. */
export async function verifyPhoneCode(phone: string, code: string): Promise<void> {
  const token = requireCode(code);
  const { data, error } = await supabase.auth.verifyOtp({ phone: requirePhone(phone), token, type: "sms" });
  if (error) throw toAuthError(error);
  if (!data.session) throw new AuthApiError("Could not start your session. Please try again.", "session_failed", 401);
}

export async function setNewPassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw toAuthError(error);
}
