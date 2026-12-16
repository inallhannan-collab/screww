import { describe, it, expect, vi, beforeEach } from "vitest";

// vi.mock is hoisted above imports, so the mocks it uses must be hoisted too.
const { auth } = vi.hoisted(() => ({
  auth: {
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    resend: vi.fn(),
    signInWithOtp: vi.fn(),
    verifyOtp: vi.fn(),
    updateUser: vi.fn(),
  },
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));

import {
  AuthApiError,
  requestPasswordReset,
  resendSignupCode,
  setNewPassword,
  signInWithPhonePassword,
  signUpWithPhone,
  toAuthError,
  toE164,
  verifyPhoneCode,
} from "@/services/authApi";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("toE164", () => {
  it("accepts the ways people type an Indian mobile number", () => {
    expect(toE164("9876543210")).toBe("+919876543210");
    expect(toE164("+91 98765 43210")).toBe("+919876543210");
    expect(toE164("091-98765-43210")).toBe("+919876543210");
  });
  it("rejects anything that is not a 10-digit mobile number starting 6-9", () => {
    expect(toE164("12345")).toBeNull();
    expect(toE164("5123456789")).toBeNull();
    expect(toE164("")).toBeNull();
  });
});

describe("signInWithPhonePassword", () => {
  it("signs in with the E.164 number, password and captcha token", async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { session: {} }, error: null });
    await signInWithPhonePassword("98765 43210", "pw12345678", "cap");
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      phone: "+919876543210",
      password: "pw12345678",
      options: { captchaToken: "cap" },
    });
  });

  it("refuses an invalid number before calling Supabase", async () => {
    await expect(signInWithPhonePassword("12345", "pw")).rejects.toMatchObject({ code: "invalid_phone" });
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("gives one message for a wrong password and an unknown number", async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: { message: "Invalid login credentials", code: "invalid_credentials", status: 400 },
    });
    await expect(signInWithPhonePassword("9876543210", "wrong")).rejects.toMatchObject({
      code: "invalid_credentials",
      message: "Incorrect mobile number or password.",
    });
  });

  it("flags a number whose sign-up was never verified", async () => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: "Phone not confirmed", code: "phone_not_confirmed", status: 400 } });
    await expect(signInWithPhonePassword("9876543210", "pw12345678")).rejects.toMatchObject({ code: "phone_not_confirmed" });
  });
});

describe("signUpWithPhone", () => {
  it("creates the account by SMS with only the allowed metadata", async () => {
    auth.signUp.mockResolvedValue({ data: { user: {}, session: null }, error: null });
    const res = await signUpWithPhone({
      phone: "9876543210",
      password: "abcd1234",
      fullName: "  Ravi Kumar ",
      role: "contractor",
      captchaToken: "cap",
    });
    expect(res).toEqual({ phone: "+919876543210", signedIn: false });
    const arg = auth.signUp.mock.calls[0][0];
    expect(arg.phone).toBe("+919876543210");
    expect(arg.email).toBeUndefined();
    expect(arg.options).toMatchObject({ channel: "sms", captchaToken: "cap" });
    expect(arg.options.data).toEqual({ full_name: "Ravi Kumar", role: "contractor" });
  });

  it("refuses an invalid number", async () => {
    await expect(signUpWithPhone({ phone: "98765", password: "abcd1234", fullName: "X", role: "homeowner" })).rejects.toBeInstanceOf(AuthApiError);
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("resends the sign-up code by SMS", async () => {
    auth.resend.mockResolvedValue({ data: {}, error: null });
    await resendSignupCode("9876543210", "cap");
    expect(auth.resend).toHaveBeenCalledWith({ type: "sms", phone: "+919876543210", options: { captchaToken: "cap" } });
  });
});

describe("password reset", () => {
  it("texts a code without ever creating an account", async () => {
    auth.signInWithOtp.mockResolvedValue({ data: {}, error: null });
    await expect(requestPasswordReset("9876543210", "cap")).resolves.toBe("+919876543210");
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      phone: "+919876543210",
      options: { shouldCreateUser: false, channel: "sms", captchaToken: "cap" },
    });
  });

  it("answers the same way for a number with no account (no enumeration)", async () => {
    auth.signInWithOtp.mockResolvedValue({ data: {}, error: { message: "Signups not allowed for otp", code: "otp_disabled", status: 422 } });
    await expect(requestPasswordReset("9876543210")).resolves.toBe("+919876543210");
  });

  it("still reports real failures such as the 60-second limit", async () => {
    auth.signInWithOtp.mockResolvedValue({
      data: {},
      error: { message: "For security purposes, you can only request this after 41 seconds.", code: "over_sms_send_rate_limit", status: 429 },
    });
    await expect(requestPasswordReset("9876543210")).rejects.toMatchObject({ code: "over_sms_send_rate_limit" });
  });

  it("verifies a 6-digit SMS code and needs a session", async () => {
    await expect(verifyPhoneCode("9876543210", "123")).rejects.toMatchObject({ code: "invalid_code" });
    auth.verifyOtp.mockResolvedValue({ data: { session: {} }, error: null });
    await verifyPhoneCode("+91 98765 43210", "12 34 56");
    expect(auth.verifyOtp).toHaveBeenCalledWith({ phone: "+919876543210", token: "123456", type: "sms" });
    auth.verifyOtp.mockResolvedValue({ data: { session: null }, error: null });
    await expect(verifyPhoneCode("9876543210", "123456")).rejects.toMatchObject({ code: "session_failed" });
  });

  it("maps a wrong or expired code", async () => {
    auth.verifyOtp.mockResolvedValue({ data: {}, error: { message: "Token has expired or is invalid", code: "otp_expired", status: 403 } });
    await expect(verifyPhoneCode("9876543210", "000000")).rejects.toMatchObject({ code: "otp_expired" });
  });

  it("saves the new password", async () => {
    auth.updateUser.mockResolvedValue({ data: {}, error: null });
    await setNewPassword("newpass123");
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "newpass123" });
  });
});

describe("toAuthError", () => {
  it("passes on the SMS hook's messages, which are written for users", () => {
    const e = toAuthError({ message: "Please use an Indian mobile number (+91).", code: "unknown", status: 400 });
    expect(e.message).toBe("Please use an Indian mobile number (+91).");
  });

  it("hides Supabase Auth's internal hook errors", () => {
    const e = toAuthError({ message: "Unexpected status code returned from hook: 500", code: "unexpected_failure", status: 500 });
    expect(e.message).not.toMatch(/hook|status code/i);
    expect(e.message).toMatch(/SMS/);
  });

  it("maps requests that never reached the server to a network error", () => {
    expect(toAuthError({ name: "AuthRetryableFetchError", message: "Failed to fetch", status: 0 }).code).toBe("network");
    expect(toAuthError({ name: "AuthRetryableFetchError", message: "Load failed", status: 0 }).code).toBe("network"); // Safari
    expect(toAuthError({ name: "AuthRetryableFetchError", message: "{}", status: 0 }).code).toBe("network");
  });

  it("does not call a 502/503/504 answer a network error", () => {
    const busy = toAuthError({ name: "AuthRetryableFetchError", message: "SMS codes are temporarily unavailable. Please try again later.", status: 503 });
    expect(busy.code).not.toBe("network");
    expect(busy.message).toBe("SMS codes are temporarily unavailable. Please try again later.");
    const gateway = toAuthError({ name: "AuthRetryableFetchError", message: "<html>504 Gateway Time-out</html>", status: 504 });
    expect(gateway.code).not.toBe("network");
    expect(gateway.message).toMatch(/busy/);
  });

  it("keeps AuthApiError instances as they are", () => {
    const original = new AuthApiError("x", "y", 418);
    expect(toAuthError(original)).toBe(original);
  });

  it("says how long to wait before another code, instead of always 'a minute'", () => {
    const perNumber = toAuthError({ message: "For security purposes, you can only request this after 41 seconds.", code: "over_sms_send_rate_limit", status: 429 });
    expect(perNumber.message).toBe("Please wait 41 seconds before asking for another code.");
    expect(perNumber.code).toBe("over_sms_send_rate_limit");
  });

  it("tells the project's hourly SMS cap apart from the 60-second wait", () => {
    const hourly = toAuthError({ message: "SMS rate limit exceeded", code: "over_sms_send_rate_limit", status: 429 });
    expect(hourly.message).toMatch(/last hour/);
    expect(hourly.message).toContain("(ref: sms-hourly)");
  });

  it("puts a reference on general messages, so a screenshot says which error it was", () => {
    expect(toAuthError({ message: "Failed to reach hook within maximum time of 5.000000 seconds", code: "hook_timeout", status: 422 }).message).toBe(
      "We could not send the SMS right now. Please try again in a minute. (ref: hook_timeout)"
    );
    expect(toAuthError({ message: "Database error saving new user", code: "unexpected_failure", status: 500 }).message).toBe(
      "The service is busy right now. Please try again in a minute. (ref: unexpected_failure)"
    );
    expect(toAuthError({ name: "AuthRetryableFetchError", message: "<html>504 Gateway Time-out</html>", status: 504 }).message).toContain("(ref: 504)");
    // The hook's own references pass through unchanged.
    expect(toAuthError({ message: "Could not send the SMS. Please try again in a minute. (ref: f2s-412)", status: 500 }).message).toBe(
      "Could not send the SMS. Please try again in a minute. (ref: f2s-412)"
    );
  });
});
