/**
 * Fast2SMS (https://www.fast2sms.com/dev/bulkV2), two routes:
 *   - "dlt": your own DLT-registered sender and template (what Screww used before; cheapest).
 *     Used when a sender id and template id are given.
 *   - "otp": Fast2SMS's own pre-approved template "Your OTP: <code>", no DLT registration needed.
 *
 * No Deno APIs here: the unit tests (src/test/fast2sms.test.ts) import this file directly.
 * Never put the code or the full number in logs or return values.
 */
export const FAST2SMS_URL = "https://www.fast2sms.com/dev/bulkV2";

/** "+919876543210" / "919876543210" / "9876543210" -> "9876543210". Anything else (incl. non-Indian) -> null. */
export function indianMobileFromE164(phone: unknown): string | null {
  if (typeof phone !== "string") return null;
  const digits = phone.replace(/\D/g, "");
  const match = /^(?:91)?([6-9]\d{9})$/.exec(digits);
  return match ? match[1] : null;
}

export interface Fast2SmsResult {
  ok: boolean;
  /** Short, log-safe description (Fast2SMS status code and message, or "timeout"/"network error"). */
  detail: string;
  /** Fast2SMS status_code when it refused the message (427 = number is on DND). */
  providerCode?: number;
}

/** DLT registration identifiers (public, not secrets). */
export interface DltTemplate {
  senderId: string;
  /** Fast2SMS "Message ID" of the approved template, which has one {#var#} for the code. */
  templateId: string;
  entityId?: string;
  chainId?: string;
}

export interface SendOtpOptions {
  apiKey: string;
  /** 10-digit Indian mobile number. */
  mobile: string;
  /** 6-digit code. */
  otp: string;
  /** Send through the DLT route with this template; without it the OTP route is used. */
  dlt?: DltTemplate | null;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  url?: string;
}

function requestBody(mobile: string, otp: string, dlt?: DltTemplate | null): Record<string, unknown> {
  if (!dlt) return { route: "otp", variables_values: otp, numbers: mobile };
  return {
    route: "dlt",
    sender_id: dlt.senderId,
    message: dlt.templateId,
    variables_values: otp,
    numbers: mobile,
    flash: 0,
    ...(dlt.entityId ? { entity_id: dlt.entityId } : {}),
    ...(dlt.chainId ? { chain_id: dlt.chainId } : {}),
  };
}

/**
 * Waits for `work` at most `waitMs`. `{ done: false }` means it is still running: it is not cancelled,
 * so the caller can let it finish in the background.
 */
export async function settleWithin<T>(work: Promise<T>, waitMs: number): Promise<{ done: true; value: T } | { done: false }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<{ done: false }>((resolve) => {
    timer = setTimeout(() => resolve({ done: false }), Math.max(0, waitMs));
  });
  try {
    return await Promise.race([work.then((value) => ({ done: true as const, value })), late]);
  } finally {
    clearTimeout(timer);
  }
}

export async function sendOtpViaFast2Sms(opts: SendOtpOptions): Promise<Fast2SmsResult> {
  const { apiKey, mobile, otp } = opts;
  if (!/^[6-9]\d{9}$/.test(mobile)) return { ok: false, detail: "invalid number" };
  if (!/^\d{6}$/.test(otp)) return { ok: false, detail: "invalid code" };

  const doFetch = opts.fetchImpl ?? fetch;
  const controller = new AbortController();
  // The send-sms hook passes a longer limit and stops waiting itself (see settleWithin).
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 4000);
  try {
    const res = await doFetch(opts.url ?? FAST2SMS_URL, {
      method: "POST",
      headers: { authorization: apiKey, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify(requestBody(mobile, otp, opts.dlt)),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as { return?: unknown; status_code?: unknown; message?: unknown };
    if (res.ok && data.return === true) return { ok: true, detail: "sent" };
    const message = Array.isArray(data.message) ? data.message.join(" ") : String(data.message ?? "");
    const detail = `${String(data.status_code ?? res.status)} ${message}`.split(otp).join("******").slice(0, 200);
    const providerCode = typeof data.status_code === "number" ? data.status_code : undefined;
    return { ok: false, detail: detail.trim() || `HTTP ${res.status}`, ...(providerCode ? { providerCode } : {}) };
  } catch (e) {
    // An abort is a DOMException, which is not an Error subclass in every runtime.
    const name = typeof e === "object" && e !== null ? String((e as { name?: unknown }).name ?? "") : "";
    return { ok: false, detail: name === "AbortError" ? "timeout" : "network error" };
  } finally {
    clearTimeout(timer);
  }
}
