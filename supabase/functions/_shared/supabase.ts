import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { HttpError } from "./http.ts";

/** Env vars injected by Supabase into every Edge Function. Fails closed if missing. */
export function requireEnv(name: string): string {
  const v = Deno.env.get(name);
  if (!v) {
    console.error(`[edge] missing env var ${name}`);
    throw new HttpError(503, "Service is not configured.", "not_configured");
  }
  return v;
}

let admin: SupabaseClient | null = null;

/** Service-role client. Never return its data to callers without filtering. */
export function adminClient(): SupabaseClient {
  if (!admin) {
    admin = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
  }
  return admin;
}

/**
 * A fresh service-role client for a password sign-in. GoTrue skips the captcha check for
 * requests carrying the service-role key, so the function verifies Turnstile itself first.
 */
export function signInClient(): SupabaseClient {
  return createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

/** Sliding-window limiter stored in Postgres (public.auth_rate_limit_hit). Fails closed. */
export async function rateLimit(bucket: string, windowSeconds: number, max: number, message: string): Promise<void> {
  const { data, error } = await adminClient().rpc("auth_rate_limit_hit", {
    _bucket: bucket,
    _window_seconds: windowSeconds,
    _max: max,
  });
  if (error) {
    console.error("[edge] rate limiter failed:", error.message);
    throw new HttpError(503, "Service temporarily unavailable. Please try again.", "rate_limiter_unavailable");
  }
  if (data !== true) throw new HttpError(429, message, "rate_limited");
}

/** Resolves the caller from `Authorization: Bearer <access token>`. */
export async function requireUser(req: Request): Promise<{ id: string; email: string | null }> {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) throw new HttpError(401, "Please sign in again.", "unauthenticated");
  const { data, error } = await adminClient().auth.getUser(token);
  if (error || !data?.user) throw new HttpError(401, "Please sign in again.", "unauthenticated");
  return { id: data.user.id, email: data.user.email ?? null };
}
