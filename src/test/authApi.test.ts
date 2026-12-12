import { describe, it, expect, vi, beforeEach } from "vitest";

// vi.mock is hoisted above imports, so the mocks it uses must be hoisted too.
const { auth, native } = vi.hoisted(() => ({
  auth: {
    signInWithPassword: vi.fn(),
    setSession: vi.fn(),
    signUp: vi.fn(),
    resend: vi.fn(),
    signInWithOtp: vi.fn(),
    verifyOtp: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    updateUser: vi.fn(),
    refreshSession: vi.fn(),
    signInWithOAuth: vi.fn(),
  },
  native: { value: false },
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth },
  SUPABASE_ANON_KEY: "anon-test-key",
  SUPABASE_FUNCTIONS_URL: "https://project.example/functions/v1",
}));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => native.value } }));

import {
  AuthApiError,
  confirmEmailChange,
  emailRedirectUrl,
  isLegacyPhoneEmail,
  requestPasswordReset,
  sendSignInCode,
  signInWithIdentifier,
  signUpWithEmail,
  startEmailChange,
  toAuthError,
  verifyEmailCode,
} from "@/services/authApi";

const fetchMock = vi.fn();
const respond = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  native.value = false;
});

describe("authApi", () => {
  it("recognises legacy phone-only addresses", () => {
    expect(isLegacyPhoneEmail("9876543210@screww.in")).toBe(true);
    expect(isLegacyPhoneEmail("someone@screww.in")).toBe(false);
    expect(isLegacyPhoneEmail("9876543210@gmail.com")).toBe(false);
    expect(isLegacyPhoneEmail(null)).toBe(false);
  });

  it("sends email links to this origin on the web and to the https site in the app", () => {
    expect(emailRedirectUrl()).toBe(`${window.location.origin}/auth/confirm`);
    native.value = true;
    expect(emailRedirectUrl()).toMatch(/^https:\/\/[^/]+\/auth\/confirm$/);
  });

  it("signs in with email + password and passes the captcha token", async () => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: null });
    await signInWithIdentifier("  User@Example.COM ", "pw12345678", "cap");
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: "user@example.com",
      password: "pw12345678",
      options: { captchaToken: "cap" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps wrong-password errors to a safe message", async () => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: "Invalid login credentials", status: 400 } });
    await expect(signInWithIdentifier("a@b.co", "x")).rejects.toMatchObject({
      code: "invalid_credentials",
      message: "Incorrect email or password.",
    });
  });

  it("signs in with phone + password through the Edge Function, then stores the session", async () => {
    fetchMock.mockReturnValue(respond(200, { access_token: "at", refresh_token: "rt" }));
    auth.setSession.mockResolvedValue({ data: {}, error: null });

    await signInWithIdentifier("+91 98765 43210", "pw12345678", "cap");

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://project.example/functions/v1/phone-login");
    expect(init.method).toBe("POST");
    expect(init.headers.apikey).toBe("anon-test-key");
    expect(JSON.parse(init.body)).toEqual({ phone: "9876543210", password: "pw12345678", captcha_token: "cap" });
    expect(auth.setSession).toHaveBeenCalledWith({ access_token: "at", refresh_token: "rt" });
  });

  it("rejects invalid phone numbers before calling the server", async () => {
    await expect(signInWithIdentifier("12345", "pw")).rejects.toBeInstanceOf(AuthApiError);
    await expect(signInWithIdentifier("5123456789", "pw")).rejects.toBeInstanceOf(AuthApiError); // must start 6-9
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("surfaces the generic phone-login failure without a session", async () => {
    fetchMock.mockReturnValue(respond(401, { error: "Incorrect mobile number or password.", code: "invalid_credentials" }));
    await expect(signInWithIdentifier("9876543210", "wrong")).rejects.toMatchObject({
      status: 401,
      message: "Incorrect mobile number or password.",
    });
    expect(auth.setSession).not.toHaveBeenCalled();
  });

  it("signs up with only whitelisted metadata and never trusts a role from elsewhere", async () => {
    auth.signUp.mockResolvedValue({ data: { session: null, user: { id: "u" } }, error: null });
    const res = await signUpWithEmail({
      email: "new@example.com",
      password: "abcd1234",
      fullName: "  Ravi Kumar ",
      role: "contractor",
      phone: "09876543210",
      captchaToken: "cap",
    });
    expect(res).toEqual({ signedIn: false });
    const arg = auth.signUp.mock.calls[0][0];
    expect(arg.email).toBe("new@example.com");
    expect(arg.options.captchaToken).toBe("cap");
    expect(arg.options.emailRedirectTo).toMatch(/\/auth\/confirm$/);
    expect(arg.options.data).toEqual({ full_name: "Ravi Kumar", role: "contractor", phone: "9876543210" });
  });

  it("refuses to sign up with a synthetic phone address", async () => {
    await expect(
      signUpWithEmail({ email: "9876543210@screww.in", password: "abcd1234", fullName: "X", role: "homeowner" }),
    ).rejects.toMatchObject({ code: "invalid_email" });
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("never creates accounts from the sign-in code and hides unknown addresses", async () => {
    auth.signInWithOtp.mockResolvedValue({ data: {}, error: { message: "Signups not allowed for otp", status: 422 } });
    await expect(sendSignInCode("nobody@example.com")).resolves.toBeUndefined();
    expect(auth.signInWithOtp.mock.calls[0][0].options.shouldCreateUser).toBe(false);
  });

  it("hides whether an address exists on password reset", async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: { message: "User not found", status: 404 } });
    await expect(requestPasswordReset("nobody@example.com", "cap")).resolves.toBeUndefined();
    expect(auth.resetPasswordForEmail.mock.calls[0][1].captchaToken).toBe("cap");
  });

  it("checks the code length before calling Supabase", async () => {
    await expect(verifyEmailCode("a@b.co", "123", "signup")).rejects.toMatchObject({ code: "invalid_code" });
    expect(auth.verifyOtp).not.toHaveBeenCalled();

    auth.verifyOtp.mockResolvedValue({ data: { session: { access_token: "x" } }, error: null });
    await verifyEmailCode("a@b.co", "12 34 56", "signup");
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email: "a@b.co", token: "123456", type: "signup" });
  });

  it("moves a legacy account to a real email only after the new address is confirmed", async () => {
    auth.updateUser.mockResolvedValue({ data: {}, error: null });
    await expect(startEmailChange("9876543210@screww.in")).rejects.toMatchObject({ code: "invalid_email" });
    expect(await startEmailChange("Me@Example.com")).toBe("me@example.com");

    auth.verifyOtp.mockResolvedValue({ data: { session: null }, error: null });
    auth.refreshSession.mockResolvedValue({ data: { user: { email: "9876543210@screww.in" } }, error: null });
    await expect(confirmEmailChange("me@example.com", "123456")).rejects.toMatchObject({ code: "not_confirmed" });

    auth.refreshSession.mockResolvedValue({ data: { user: { email: "me@example.com" } }, error: null });
    await expect(confirmEmailChange("me@example.com", "123456")).resolves.toBeUndefined();
  });

  it("maps rate limits and captcha failures", () => {
    expect(toAuthError({ code: "over_email_send_rate_limit", status: 429 }).code).toBe("over_email_send_rate_limit");
    expect(toAuthError({ message: "captcha protection: request disallowed" }).code).toBe("captcha_failed");
    expect(toAuthError({ name: "AuthRetryableFetchError", message: "Failed to fetch" }).code).toBe("network");
  });
});
