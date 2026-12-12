/**
 * Authentication client. Everything goes through Supabase Auth (free):
 *   - email + password, email 6-digit code (sign-up confirmation, passwordless sign-in, reset),
 *   - Google (web redirect, or the system browser + deep link inside the Android app),
 *   - phone + password for accounts whose phone was verified by SMS in the past
 *     (Edge Function `phone-login`; the phone -> email mapping never reaches the browser).
 * There is no SMS and no custom OTP storage. Cloudflare Turnstile tokens are passed to every call
 * that Supabase Auth checks for a captcha.
 */
import { Capacitor } from "@capacitor/core";
import { supabase, SUPABASE_ANON_KEY, SUPABASE_FUNCTIONS_URL } from "@/integrations/supabase/client";
import { normalizeIndianMobile } from "@/lib/passwordPolicy";

export class AuthApiError extends Error {
  constructor(message: string, public code: string, public status: number) {
    super(message);
  }
}

/** Deep link the Android app registers for OAuth and email links (see AndroidManifest.xml). */
export const NATIVE_AUTH_CALLBACK = "in.screww.app://auth/callback";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Accounts created by the old phone sign-up have an undeliverable <phone>@screww.in address. */
export function isLegacyPhoneEmail(email: string | null | undefined): boolean {
  return /^[6-9]\d{9}@screww\.in$/i.test(email ?? "");
}

export function normalizeEmail(input: string): string | null {
  const e = input.trim().toLowerCase();
  return EMAIL_RE.test(e) && e.length <= 254 ? e : null;
}

function requireEmail(input: string): string {
  const e = normalizeEmail(input);
  if (!e) throw new AuthApiError("Please enter a valid email address.", "invalid_email", 400);
  if (isLegacyPhoneEmail(e)) throw new AuthApiError("Please use your own email address.", "invalid_email", 400);
  return e;
}

function isNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function webOrigin(): string {
  return typeof window === "undefined" ? "" : window.location.origin;
}

/** Where email links land. On Android this is the https site, which App Links open in the app. */
export function emailRedirectUrl(): string {
  const site = (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/+$/, "");
  const base = isNative() ? site || "https://screww.in" : webOrigin();
  return `${base}/auth/confirm`;
}

/** Maps Supabase Auth errors to messages that are safe and useful to show. */
export function toAuthError(err: unknown): AuthApiError {
  if (err instanceof AuthApiError) return err;
  const e = (err ?? {}) as { message?: string; code?: string; status?: number; name?: string };
  const code = e.code || "";
  const msg = e.message || "";
  const status = typeof e.status === "number" ? e.status : 400;
  const map: Record<string, string> = {
    invalid_credentials: "Incorrect email or password.",
    email_not_confirmed: "Please confirm your email first. We can send you a new code.",
    otp_expired: "This code is wrong or has expired. Please request a new one.",
    otp_disabled: "Code sign-in is not available for this account.",
    over_email_send_rate_limit: "Too many emails were sent. Please wait a few minutes and try again.",
    over_request_rate_limit: "Too many attempts. Please wait a few minutes and try again.",
    captcha_failed: "The security check failed. Please try again.",
    weak_password: "Please choose a stronger password (at least 8 characters with letters and numbers).",
    same_password: "Your new password must be different from the old one.",
    user_already_exists: "An account with this email already exists. Please sign in.",
    email_exists: "This email is already used by another account.",
    signup_disabled: "New sign-ups are temporarily closed.",
    user_banned: "This account has been suspended. Please contact support.",
    validation_failed: "Please check the details you entered.",
  };
  if (map[code]) return new AuthApiError(map[code], code, status);
  if (/invalid login credentials/i.test(msg)) return new AuthApiError(map.invalid_credentials, "invalid_credentials", 400);
  if (/email not confirmed/i.test(msg)) return new AuthApiError(map.email_not_confirmed, "email_not_confirmed", 400);
  if (/captcha/i.test(msg)) return new AuthApiError(map.captcha_failed, "captcha_failed", 400);
  if (/expired|invalid.*(otp|token)/i.test(msg)) return new AuthApiError(map.otp_expired, "otp_expired", 400);
  if (/rate limit|too many/i.test(msg)) return new AuthApiError(map.over_request_rate_limit, "rate_limited", 429);
  if (/fetch|network/i.test(msg) || e.name === "AuthRetryableFetchError") {
    return new AuthApiError("Network error. Please check your connection and try again.", "network", 0);
  }
  return new AuthApiError(msg || "Something went wrong. Please try again.", code || "error", status);
}

// ---------------------------------------------------------------------------------------------
// Password sign-in
// ---------------------------------------------------------------------------------------------
export async function signInWithEmailPassword(email: string, password: string, captchaToken?: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({
    email: requireEmailForSignIn(email),
    password,
    options: { captchaToken },
  });
  if (error) throw toAuthError(error);
}

// Sign-in accepts legacy <phone>@screww.in emails too (they are real accounts).
function requireEmailForSignIn(input: string): string {
  const e = normalizeEmail(input);
  if (!e) throw new AuthApiError("Please enter a valid email address.", "invalid_email", 400);
  return e;
}

export async function signInWithPhonePassword(phone: string, password: string, captchaToken?: string): Promise<void> {
  const p = normalizeIndianMobile(phone);
  if (!p) throw new AuthApiError("Please enter a valid 10-digit mobile number.", "invalid_phone", 400);

  let res: Response;
  try {
    res = await fetch(`${SUPABASE_FUNCTIONS_URL}/phone-login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ phone: p, password, captcha_token: captchaToken ?? null }),
    });
  } catch {
    throw new AuthApiError("Network error. Please check your connection and try again.", "network", 0);
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof data.access_token !== "string" || typeof data.refresh_token !== "string") {
    throw new AuthApiError(
      (typeof data.error === "string" && data.error) || "Incorrect mobile number or password.",
      (typeof data.code === "string" && data.code) || "invalid_credentials",
      res.status || 401,
    );
  }
  const { error } = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
  if (error) throw toAuthError(error);
}

/** "Email or mobile number" + password. */
export async function signInWithIdentifier(identifier: string, password: string, captchaToken?: string): Promise<void> {
  const id = identifier.trim();
  if (id.includes("@")) return signInWithEmailPassword(id, password, captchaToken);
  return signInWithPhonePassword(id, password, captchaToken);
}

// ---------------------------------------------------------------------------------------------
// Sign-up (email + password, confirmed by a 6-digit code)
// ---------------------------------------------------------------------------------------------
export interface SignUpInput {
  email: string;
  password: string;
  fullName: string;
  role: "homeowner" | "contractor";
  phone?: string;
  category?: string;
  captchaToken?: string;
}

/**
 * Creates the account and emails a 6-digit code. For an address that already has an account Supabase
 * answers the same way (and sends nothing), so the screen never reveals who is registered.
 */
export async function signUpWithEmail(input: SignUpInput): Promise<{ signedIn: boolean }> {
  const email = requireEmail(input.email);
  const phone = input.phone ? normalizeIndianMobile(input.phone) : null;
  const { data, error } = await supabase.auth.signUp({
    email,
    password: input.password,
    options: {
      captchaToken: input.captchaToken,
      emailRedirectTo: emailRedirectUrl(),
      data: {
        full_name: input.fullName.trim().slice(0, 120),
        role: input.role,
        ...(phone ? { phone } : {}),
        ...(input.category ? { category: input.category } : {}),
      },
    },
  });
  if (error) throw toAuthError(error);
  return { signedIn: Boolean(data.session) };
}

export async function resendSignupCode(email: string, captchaToken?: string): Promise<void> {
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: requireEmail(email),
    options: { captchaToken, emailRedirectTo: emailRedirectUrl() },
  });
  if (error) throw toAuthError(error);
}

// ---------------------------------------------------------------------------------------------
// Email codes
// ---------------------------------------------------------------------------------------------
/** Passwordless sign-in: emails a 6-digit code. Never creates an account. */
export async function sendSignInCode(email: string, captchaToken?: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({
    email: requireEmailForSignIn(email),
    options: { shouldCreateUser: false, captchaToken, emailRedirectTo: emailRedirectUrl() },
  });
  // "Signups not allowed for otp" means there is no such account. Answer as if a code was sent.
  if (error && !/signups? not allowed|user not found/i.test(error.message)) throw toAuthError(error);
}

export type EmailCodeType = "email" | "signup" | "recovery" | "email_change";

export async function verifyEmailCode(email: string, code: string, type: EmailCodeType): Promise<void> {
  const token = code.replace(/\D/g, "");
  if (token.length !== 6) throw new AuthApiError("Please enter the 6-digit code.", "invalid_code", 400);
  const { data, error } = await supabase.auth.verifyOtp({ email: requireEmailForSignIn(email), token, type });
  if (error) throw toAuthError(error);
  if (!data.session && type !== "email_change") {
    throw new AuthApiError("Could not start your session. Please try again.", "session_failed", 401);
  }
}

// ---------------------------------------------------------------------------------------------
// Password reset: emailed code (works in the app and on any device) or link (/auth/confirm)
// ---------------------------------------------------------------------------------------------
export async function requestPasswordReset(email: string, captchaToken?: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(requireEmailForSignIn(email), {
    captchaToken,
    redirectTo: emailRedirectUrl(),
  });
  // Unknown addresses get the same answer (no account enumeration).
  if (error && !/user not found/i.test(error.message)) throw toAuthError(error);
}

export async function setNewPassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw toAuthError(error);
}

// ---------------------------------------------------------------------------------------------
// Moving a legacy phone-only account to a real email
// ---------------------------------------------------------------------------------------------
export async function startEmailChange(newEmail: string): Promise<string> {
  const email = requireEmail(newEmail);
  const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: emailRedirectUrl() });
  if (error) throw toAuthError(error);
  return email;
}

export async function confirmEmailChange(newEmail: string, code: string): Promise<void> {
  await verifyEmailCode(newEmail, code, "email_change");
  const { data, error } = await supabase.auth.refreshSession();
  if (error) throw toAuthError(error);
  if (!data.user || data.user.email?.toLowerCase() !== newEmail.toLowerCase()) {
    throw new AuthApiError("Your email is not confirmed yet. Please check the code and try again.", "not_confirmed", 400);
  }
}

// ---------------------------------------------------------------------------------------------
// Google
// ---------------------------------------------------------------------------------------------
const OAUTH_INTENT_KEY = "screww_oauth_intent";

export interface OAuthIntent {
  role?: "homeowner" | "contractor";
  redirect?: string;
}

export function readOAuthIntent(): OAuthIntent {
  try {
    const raw = sessionStorage.getItem(OAUTH_INTENT_KEY) || localStorage.getItem(OAUTH_INTENT_KEY);
    sessionStorage.removeItem(OAUTH_INTENT_KEY);
    localStorage.removeItem(OAUTH_INTENT_KEY);
    const parsed = raw ? (JSON.parse(raw) as OAuthIntent) : {};
    return {
      role: parsed.role === "contractor" ? "contractor" : parsed.role === "homeowner" ? "homeowner" : undefined,
      redirect: typeof parsed.redirect === "string" ? parsed.redirect : undefined,
    };
  } catch {
    return {};
  }
}

/**
 * Web: full-page redirect to Google, back to /auth/callback.
 * Android: Google refuses sign-in inside embedded WebViews, so the URL opens in the system browser
 * (Custom Tab) and Google returns to in.screww.app://auth/callback, handled in src/lib/nativeAuth.ts.
 */
export async function signInWithGoogle(intent: OAuthIntent = {}): Promise<void> {
  try {
    // localStorage too: the native round-trip may restart the WebView.
    const raw = JSON.stringify(intent);
    sessionStorage.setItem(OAUTH_INTENT_KEY, raw);
    localStorage.setItem(OAUTH_INTENT_KEY, raw);
  } catch {
    /* ignore */
  }

  if (isNative()) {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: NATIVE_AUTH_CALLBACK, skipBrowserRedirect: true, queryParams: { prompt: "select_account" } },
    });
    if (error || !data?.url) throw toAuthError(error || new Error("Could not start Google sign-in."));
    const { Browser } = await import("@capacitor/browser");
    await Browser.open({ url: data.url, windowName: "_self" });
    return;
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${webOrigin()}/auth/callback`, queryParams: { prompt: "select_account" } },
  });
  if (error) throw toAuthError(error);
}
