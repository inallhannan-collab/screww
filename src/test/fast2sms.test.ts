import { describe, it, expect, vi } from "vitest";
import { FAST2SMS_URL, indianMobileFromE164, sendOtpViaFast2Sms, settleWithin } from "../../supabase/functions/_shared/fast2sms";

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

describe("indianMobileFromE164", () => {
  it("returns the 10-digit number for Indian mobiles", () => {
    expect(indianMobileFromE164("+919876543210")).toBe("9876543210");
    expect(indianMobileFromE164("919876543210")).toBe("9876543210");
    expect(indianMobileFromE164("9876543210")).toBe("9876543210");
  });
  it("rejects foreign, landline and malformed numbers", () => {
    expect(indianMobileFromE164("+14155550123")).toBeNull();
    expect(indianMobileFromE164("+915123456789")).toBeNull();
    expect(indianMobileFromE164("")).toBeNull();
    expect(indianMobileFromE164(undefined)).toBeNull();
  });
});

describe("sendOtpViaFast2Sms", () => {
  it("posts to the OTP route with the key in the authorization header", async () => {
    const fetchImpl = vi.fn(() => json(200, { return: true, request_id: "r1", message: ["SMS sent successfully."] }));
    const res = await sendOtpViaFast2Sms({ apiKey: "k-test", mobile: "9876543210", otp: "123456", fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(res).toEqual({ ok: true, detail: "sent" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(FAST2SMS_URL);
    expect((init.headers as Record<string, string>).authorization).toBe("k-test");
    expect(JSON.parse(String(init.body))).toEqual({ route: "otp", variables_values: "123456", numbers: "9876543210" });
  });

  it("uses the DLT route with the registered sender and template when given", async () => {
    const fetchImpl = vi.fn(() => json(200, { return: true }));
    const res = await sendOtpViaFast2Sms({
      apiKey: "k",
      mobile: "9876543210",
      otp: "123456",
      dlt: { senderId: "SNDRID", templateId: "100001", entityId: "E1", chainId: "C1" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(res.ok).toBe(true);
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      route: "dlt",
      sender_id: "SNDRID",
      message: "100001",
      variables_values: "123456",
      numbers: "9876543210",
      flash: 0,
      entity_id: "E1",
      chain_id: "C1",
    });
  });

  it("reports the provider code for DND numbers", async () => {
    const fetchImpl = vi.fn(() => json(400, { return: false, status_code: 427, message: "Number blocked in DND list" }));
    const res = await sendOtpViaFast2Sms({ apiKey: "k", mobile: "9876543210", otp: "123456", fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(res).toMatchObject({ ok: false, providerCode: 427 });
  });

  it("reports a refusal without ever including the code", async () => {
    const fetchImpl = vi.fn(() => json(400, { return: false, status_code: 412, message: "Invalid code 123456" }));
    const res = await sendOtpViaFast2Sms({ apiKey: "k", mobile: "9876543210", otp: "123456", fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(res.ok).toBe(false);
    expect(res.detail).toContain("412");
    expect(res.detail).not.toContain("123456");
  });

  it("treats HTTP 200 with return:false as a failure", async () => {
    const fetchImpl = vi.fn(() => json(200, { return: false, status_code: 999, message: "Insufficient balance" }));
    const res = await sendOtpViaFast2Sms({ apiKey: "k", mobile: "9876543210", otp: "654321", fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(res).toEqual({ ok: false, detail: "999 Insufficient balance", providerCode: 999 });
  });

  it("gives up before Supabase Auth's 5-second hook limit", async () => {
    const fetchImpl = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );
    const res = await sendOtpViaFast2Sms({ apiKey: "k", mobile: "9876543210", otp: "123456", timeoutMs: 20, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(res).toEqual({ ok: false, detail: "timeout" });
  });

  it("a slow send is not cut off: the hook stops waiting, the send still finishes", async () => {
    let answer: (r: Response) => void = () => {};
    const fetchImpl = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)));
    const sending = sendOtpViaFast2Sms({ apiKey: "k", mobile: "9876543210", otp: "123456", timeoutMs: 1000, fetchImpl: fetchImpl as unknown as typeof fetch });

    expect(await settleWithin(sending, 20)).toEqual({ done: false });
    answer(new Response(JSON.stringify({ return: true }), { status: 200 }));
    expect(await sending).toEqual({ ok: true, detail: "sent" });
  });

  it("settleWithin returns the result when it comes in time", async () => {
    const quick = sendOtpViaFast2Sms({ apiKey: "k", mobile: "9876543210", otp: "123456", fetchImpl: (() => json(200, { return: true })) as unknown as typeof fetch });
    expect(await settleWithin(quick, 1000)).toEqual({ done: true, value: { ok: true, detail: "sent" } });
    expect(await settleWithin(Promise.resolve(1), -50)).toEqual({ done: true, value: 1 });
  });

  it("refuses bad input without calling Fast2SMS", async () => {
    const fetchImpl = vi.fn();
    expect((await sendOtpViaFast2Sms({ apiKey: "k", mobile: "12345", otp: "123456", fetchImpl })).ok).toBe(false);
    expect((await sendOtpViaFast2Sms({ apiKey: "k", mobile: "9876543210", otp: "12ab", fetchImpl })).ok).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
