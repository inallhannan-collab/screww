/**
 * HTTP helpers shared by the Screww Edge Functions (Deno).
 * CORS allow-list, JSON parsing with a size cap, uniform errors that never leak internals.
 */

// Production web origins + Capacitor (Android: https://localhost, iOS: capacitor://localhost) + local dev.
// Extend with the ALLOWED_ORIGINS secret: "https://a.example,https://b.example".
const DEFAULT_ALLOWED_ORIGINS = [
  "https://screww.in",
  "https://www.screww.in",
  "https://screww1.netlify.app",
  "https://localhost",
  "capacitor://localhost",
  "http://localhost",
  "http://localhost:8080",
  "http://127.0.0.1:8080",
];

export function allowedOrigins(): string[] {
  const extra = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return [...DEFAULT_ALLOWED_ORIGINS, ...extra];
}

export class HttpError extends Error {
  constructor(public status: number, public publicMessage: string, public code = "error") {
    super(publicMessage);
  }
}

function corsHeaders(origin: string | null): Record<string, string> {
  const h: Record<string, string> = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    Vary: "Origin",
    "X-Content-Type-Options": "nosniff",
  };
  if (origin && allowedOrigins().includes(origin)) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Headers"] = "authorization, x-client-info, apikey, content-type";
    h["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    h["Access-Control-Max-Age"] = "600";
  }
  return h;
}

export function json(req: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders(req.headers.get("origin")) });
}

/**
 * Client IP, only used for rate limiting. cf-connecting-ip is set by Cloudflare in front of Supabase and
 * cannot be supplied by the client; the first x-forwarded-for entry can be, so it is only a fallback.
 */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for") ?? "";
  return (
    req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    fwd.split(",")[0].trim() ||
    "unknown"
  ).slice(0, 64);
}

/**
 * Wraps a POST JSON handler: origin allow-list, CORS preflight, 10 kB body cap,
 * object-only JSON, and errors mapped to { error, code } without internal details.
 */
export function postHandler(
  fn: (body: Record<string, unknown>, req: Request) => Promise<{ status?: number; body: unknown }>,
): (req: Request) => Promise<Response> {
  return async (req) => {
    const origin = req.headers.get("origin");
    // Browsers always send Origin on cross-origin POSTs; reject unknown ones. Native/server callers
    // may omit it, so rate limits and captcha are the real abuse controls.
    if (origin && !allowedOrigins().includes(origin)) {
      return json(req, 403, { error: "Origin not allowed", code: "origin_not_allowed" });
    }
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });
    if (req.method !== "POST") return json(req, 405, { error: "Method not allowed", code: "method_not_allowed" });

    let body: Record<string, unknown>;
    try {
      const raw = await req.text();
      if (raw.length > 10_000) throw new Error("too large");
      const parsed = raw ? JSON.parse(raw) : {};
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
      body = parsed as Record<string, unknown>;
    } catch {
      return json(req, 400, { error: "Invalid request body", code: "bad_request" });
    }

    try {
      const res = await fn(body, req);
      return json(req, res.status ?? 200, res.body);
    } catch (err) {
      if (err instanceof HttpError) return json(req, err.status, { error: err.publicMessage, code: err.code });
      console.error("[edge] unexpected error:", err instanceof Error ? err.message : String(err));
      return json(req, 500, { error: "Something went wrong. Please try again.", code: "server_error" });
    }
  };
}

/** Constant-time string comparison (for shared-secret headers). */
export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
