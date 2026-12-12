/**
 * POST /functions/v1/send-push      (called by the database, not by the app)
 *
 * The notify_push trigger on public.notifications posts { notification_id } here with the
 * x-push-secret header. This function loads that notification and the user's device tokens with the
 * service role and sends it through Firebase Cloud Messaging HTTP v1 (free, no billing account needed).
 * Only ids come in, so a leaked secret can re-send existing notifications but never invent text.
 *
 * Secrets (supabase secrets set …): PUSH_WEBHOOK_SECRET, FCM_SERVICE_ACCOUNT_JSON.
 * Not configured → 503 and nothing is sent; the notification itself is already saved.
 */
import { adminClient } from "../_shared/supabase.ts";

type ServiceAccount = { project_id: string; client_email: string; private_key: string; token_uri?: string };

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

function timingSafeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

const b64url = (data: Uint8Array | string) =>
  btoa(typeof data === "string" ? data : String.fromCharCode(...data))
    .replace(/=+$/, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

let cachedToken: { value: string; expires: number } | null = null;

/** OAuth access token for FCM from the service account (JWT bearer grant, RS256 via WebCrypto). */
async function fcmAccessToken(sa: ServiceAccount): Promise<string> {
  if (cachedToken && cachedToken.expires > Date.now() + 60_000) return cachedToken.value;
  const now = Math.floor(Date.now() / 1000);
  const tokenUri = sa.token_uri || "https://oauth2.googleapis.com/token";
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: tokenUri,
      iat: now,
      exp: now + 3600,
    }),
  );
  const pem = sa.private_key.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${claims}`)));
  const assertion = `${header}.${claims}.${b64url(sig)}`;

  const res = await fetch(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!res.ok) throw new Error(`token endpoint ${res.status}`);
  const body = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = { value: body.access_token, expires: Date.now() + body.expires_in * 1000 };
  return body.access_token;
}

/** In-app path only (the app navigates to it on tap); anything else becomes the notifications page. */
function safeLink(link: unknown): string {
  return typeof link === "string" && /^\/(?![/\\])[^\s]{0,499}$/.test(link) ? link : "/notifications";
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { ok: false });

  const secret = Deno.env.get("PUSH_WEBHOOK_SECRET") ?? "";
  const saRaw = Deno.env.get("FCM_SERVICE_ACCOUNT_JSON") ?? "";
  if (!secret || !saRaw) return json(503, { ok: false, error: "not_configured" });
  if (!timingSafeEqual(req.headers.get("x-push-secret") ?? "", secret)) return json(401, { ok: false });

  let notificationId = "";
  try {
    const body = (await req.json()) as { notification_id?: unknown };
    notificationId = typeof body.notification_id === "string" ? body.notification_id : "";
  } catch {
    /* fallthrough */
  }
  if (!/^[0-9a-f-]{36}$/i.test(notificationId)) return json(400, { ok: false });

  const db = adminClient();
  const { data: n } = await db
    .from("notifications")
    .select("id, user_id, title, message, link, type, created_at")
    .eq("id", notificationId)
    .maybeSingle();
  // Old notifications are never re-sent (the secret could otherwise replay history).
  if (!n || Date.now() - Date.parse(n.created_at) > 10 * 60 * 1000) return json(200, { ok: true, sent: 0 });

  const { data: tokens } = await db.from("device_tokens").select("token").eq("user_id", n.user_id).limit(10);
  if (!tokens?.length) return json(200, { ok: true, sent: 0 });

  let sa: ServiceAccount;
  try {
    sa = JSON.parse(saRaw);
  } catch {
    console.error("[send-push] FCM_SERVICE_ACCOUNT_JSON is not valid JSON");
    return json(503, { ok: false, error: "not_configured" });
  }

  try {
    const access = await fcmAccessToken(sa);
    let sent = 0;
    const dead: string[] = [];
    for (const { token } of tokens) {
      const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
        method: "POST",
        headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          message: {
            token,
            notification: {
              title: String(n.title || "SCREWW").slice(0, 100),
              body: String(n.message || "").slice(0, 240),
            },
            data: { link: safeLink(n.link), notification_id: n.id, type: String(n.type || "general") },
            android: { priority: "HIGH", notification: { channel_id: "screww_default", tag: n.id } },
          },
        }),
      });
      if (res.ok) {
        sent++;
      } else if (res.status === 404 || res.status === 400) {
        // UNREGISTERED / invalid token: the app was uninstalled or the token rotated.
        const text = await res.text();
        if (/UNREGISTERED|registration token|INVALID_ARGUMENT/i.test(text)) dead.push(token);
      } else {
        console.error("[send-push] FCM error", res.status);
      }
    }
    if (dead.length) await db.from("device_tokens").delete().in("token", dead);
    return json(200, { ok: true, sent });
  } catch (e) {
    console.error("[send-push] failed:", e instanceof Error ? e.message : String(e));
    return json(502, { ok: false });
  }
});
