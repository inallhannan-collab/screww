/**
 * Phase 2: free authentication on Supabase Auth (no SMS, no custom OTP tables).
 * Runs against the LOCAL Supabase stack: GoTrue sends real emails to Mailpit and the
 * `phone-login` Edge Function is served by the local edge runtime.
 *
 *   bash scripts/test-security-local.sh tests/security/phase2-auth.test.ts
 */
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { anon, service, createUser, enabled, testPhone, ANON } from "./helpers";

const FUNCTIONS = process.env.SUPABASE_TEST_FUNCTIONS_URL || "";
const MAILPIT = (process.env.SUPABASE_TEST_MAILPIT_URL || "").replace(/\/+$/, "");
const ready = enabled && Boolean(FUNCTIONS && MAILPIT);

const uniqueEmail = (tag: string) => `${tag}-${randomUUID().slice(0, 8)}@example.com`;
const strongPassword = () => `Pw-${randomUUID().slice(0, 10)}9`;

/** Waits for the newest email to `to` and returns the 6-digit code in it. */
async function codeFor(to: string, after = 0): Promise<string> {
  for (let i = 0; i < 40; i += 1) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
    const body = (await res.json()) as { messages?: Array<{ ID: string; Created: string }> };
    const latest = (body.messages || [])
      .filter((m) => Date.parse(m.Created) >= after)
      .sort((a, b) => Date.parse(b.Created) - Date.parse(a.Created))[0];
    if (latest) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${latest.ID}`)).json()) as { HTML?: string; Text?: string };
      const html = msg.HTML || msg.Text || "";
      const m = html.match(/>\s*(\d{6})\s*</) || html.match(/\b(\d{6})\b/);
      if (m) return m[1];
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`no email with a code for ${to}`);
}

async function phoneLogin(body: Record<string, unknown>, headers: Record<string, string> = {}) {
  const res = await fetch(`${FUNCTIONS}/phone-login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: ANON, Authorization: `Bearer ${ANON}`, ...headers },
    body: JSON.stringify({ captcha_token: null, ...body }),
  });
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

describe.skipIf(!ready)("phase 2 — free auth (Supabase Auth + phone-login)", () => {
  beforeAll(async () => {
    // Earlier runs within 15 minutes would otherwise trip the sign-in limits.
    await service().from("auth_rate_events").delete().like("bucket", "login:%");
  });

  describe("old SMS/OTP surface is gone", () => {
    it.each([
      ["auth_otp_create", { _phone: "9876543210", _purpose: "login", _code_hash: "x" }],
      ["auth_otp_consume", { _phone: "9876543210", _purpose: "login", _code_hash: "x" }],
      ["verify_otp_code", { _phone: "9876543210", _code: "123456" }],
      ["record_otp_verification", { _phone: "9876543210" }],
      ["reset_user_password_by_identifier", { _identifier: "9876543210", _new_password: "x" }],
      ["purge_test_launch_data", {}],
    ])("%s cannot be called", async (fn, args) => {
      const { error } = await anon().rpc(fn as never, args as never);
      expect(error).not.toBeNull();
    });

    it("phone -> account lookup and the rate limiter are server-only", async () => {
      const user = await createUser();
      for (const client of [anon(), user.client]) {
        expect((await client.rpc("auth_find_accounts_by_phone" as never, { _phone: user.phone } as never)).error).not.toBeNull();
        expect(
          (await client.rpc("auth_rate_limit_hit" as never, { _bucket: "x", _window_seconds: 60, _max: 1 } as never)).error,
        ).not.toBeNull();
        expect((await client.from("auth_rate_events" as never).select("*")).error).not.toBeNull();
      }
    });

    it("users cannot add a verified phone for themselves", async () => {
      const user = await createUser();
      const { error } = await user.client
        .from("verified_phones")
        .insert({ user_id: user.id, phone: testPhone(), kind: "primary" });
      expect(error).not.toBeNull();
    });
  });

  describe("email sign-up", () => {
    it("never grants admin from sign-up metadata, and needs the emailed code", async () => {
      const email = uniqueEmail("signup");
      const password = strongPassword();
      const started = Date.now() - 1000;
      const client = anon();
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: { data: { full_name: "Mallory", role: "admin", avatar_url: "http://evil.example/x.png" } },
      });
      expect(error).toBeNull();
      expect(data.session).toBeNull(); // confirmation required

      // Not confirmed yet: password sign-in is refused.
      const early = await anon().auth.signInWithPassword({ email, password });
      expect(early.error).not.toBeNull();

      const code = await codeFor(email, started);
      const verified = await client.auth.verifyOtp({ email, token: code, type: "signup" });
      expect(verified.error).toBeNull();
      expect(verified.data.session).not.toBeNull();

      const uid = verified.data.user!.id;
      const { data: roles } = await service().from("user_roles").select("role").eq("user_id", uid);
      expect((roles || []).map((r) => r.role)).toEqual(["homeowner"]);
      const { data: profile } = await service().from("profiles").select("email, full_name, avatar_url").eq("id", uid).single();
      expect(profile?.email).toBe(email);
      expect(profile?.avatar_url || "").toBe(""); // http:// avatars are dropped
      expect((await client.rpc("is_admin" as never)).data).toBe(false);
    });

    it("creates a contractor profile for professional sign-ups", async () => {
      const email = uniqueEmail("pro");
      const { data } = await anon().auth.signUp({
        email,
        password: strongPassword(),
        options: { data: { full_name: "Ravi Builders", role: "contractor" } },
      });
      const uid = data.user!.id;
      const { data: roles } = await service().from("user_roles").select("role").eq("user_id", uid);
      expect((roles || []).map((r) => r.role)).toEqual(["contractor"]);
      const { data: cp } = await service().from("contractor_profiles").select("id").eq("user_id", uid);
      expect(cp?.length).toBe(1);
    });

    it("does not reveal whether an email is already registered", async () => {
      const email = uniqueEmail("dupe");
      await service().auth.admin.createUser({ email, password: strongPassword(), email_confirm: true });
      const { data, error } = await anon().auth.signUp({ email, password: strongPassword() });
      expect(error).toBeNull();
      expect(data.session).toBeNull();
    });
  });

  describe("email codes", () => {
    it("signs an existing user in with a 6-digit code", async () => {
      const email = uniqueEmail("otp");
      await service().auth.admin.createUser({ email, password: strongPassword(), email_confirm: true });
      const started = Date.now() - 1000;
      const client = anon();
      expect((await client.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })).error).toBeNull();
      const code = await codeFor(email, started);

      const wrong = await anon().auth.verifyOtp({ email, token: code === "000000" ? "111111" : "000000", type: "email" });
      expect(wrong.error).not.toBeNull();

      const ok = await client.auth.verifyOtp({ email, token: code, type: "email" });
      expect(ok.error).toBeNull();
      expect(ok.data.session).not.toBeNull();

      // Codes are single-use.
      const again = await anon().auth.verifyOtp({ email, token: code, type: "email" });
      expect(again.error).not.toBeNull();
    });

    it("never creates an account from a sign-in code request", async () => {
      const email = uniqueEmail("ghost");
      const { error } = await anon().auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
      expect(error).not.toBeNull();
      const { data } = await service().from("profiles").select("id").eq("email", email);
      expect(data?.length ?? 0).toBe(0);
    });

    it("resets a password with the emailed code", async () => {
      const email = uniqueEmail("reset");
      const oldPassword = strongPassword();
      await service().auth.admin.createUser({ email, password: oldPassword, email_confirm: true });
      const started = Date.now() - 1000;
      const client = anon();
      expect((await client.auth.resetPasswordForEmail(email)).error).toBeNull();
      const code = await codeFor(email, started);
      expect((await client.auth.verifyOtp({ email, token: code, type: "recovery" })).error).toBeNull();

      const newPassword = strongPassword();
      expect((await client.auth.updateUser({ password: newPassword })).error).toBeNull();
      expect((await anon().auth.signInWithPassword({ email, password: oldPassword })).error).not.toBeNull();
      expect((await anon().auth.signInWithPassword({ email, password: newPassword })).error).toBeNull();
    });

    it("rejects weak passwords", async () => {
      const { error } = await anon().auth.signUp({ email: uniqueEmail("weak"), password: "abcdefgh" });
      expect(error).not.toBeNull();
    });
  });

  describe("legacy phone-only accounts", () => {
    it("move to a real email after confirming a code sent to the new address", async () => {
      const user = await createUser(); // <phone>@screww.in, like the old SMS sign-up
      const newEmail = uniqueEmail("moved");
      const started = Date.now() - 1000;
      expect((await user.client.auth.updateUser({ email: newEmail })).error).toBeNull();
      const code = await codeFor(newEmail, started);
      expect((await user.client.auth.verifyOtp({ email: newEmail, token: code, type: "email_change" })).error).toBeNull();

      const { data: refreshed } = await user.client.auth.refreshSession();
      expect(refreshed.user?.email).toBe(newEmail);
      const { data: profile } = await service().from("profiles").select("email").eq("id", user.id).single();
      expect(profile?.email).toBe(newEmail); // trigger keeps profiles.email in step

      // The old phone keeps working with the same password.
      const res = await phoneLogin({ phone: user.phone, password: user.password });
      expect(res.status).toBe(200);
    });
  });

  describe("phone + password (Edge Function)", () => {
    it("signs in a phone that was verified in the past and returns a working session", async () => {
      const user = await createUser();
      const res = await phoneLogin({ phone: `+91 ${user.phone}`, password: user.password });
      expect(res.status).toBe(200);
      expect(typeof res.json.access_token).toBe("string");
      expect(typeof res.json.refresh_token).toBe("string");
      expect(Object.keys(res.json).sort()).toEqual(["access_token", "refresh_token"]); // no email or user data leaks

      const client = anon();
      await client.auth.setSession({ access_token: res.json.access_token as string, refresh_token: res.json.refresh_token as string });
      const { data } = await client.auth.getUser();
      expect(data.user?.id).toBe(user.id);
    });

    it("gives the same answer for a wrong password and an unknown number", async () => {
      const user = await createUser();
      const wrong = await phoneLogin({ phone: user.phone, password: "not-the-password-1" });
      const unknown = await phoneLogin({ phone: testPhone(), password: "not-the-password-1" });
      expect(wrong.status).toBe(401);
      expect(unknown.status).toBe(401);
      expect(wrong.json).toEqual(unknown.json);
    });

    it("does not let a phone typed into a profile become a login", async () => {
      const email = uniqueEmail("victim");
      const password = strongPassword();
      const phone = testPhone();
      const { data } = await service().auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { phone },
      });
      await service().from("profiles").update({ phone }).eq("id", data.user!.id);
      const res = await phoneLogin({ phone, password });
      expect(res.status).toBe(401);
    });

    it("rejects malformed input and foreign web origins", async () => {
      // Malformed input gets the same generic answer as a wrong password.
      expect((await phoneLogin({ phone: "12345", password: "x" })).status).toBe(401);
      expect((await phoneLogin({ phone: "9876543210" })).status).toBe(401);
      expect((await phoneLogin({ phone: "9876543210", password: "x" }, { Origin: "https://evil.example" })).status).toBe(403);
      const get = await fetch(`${FUNCTIONS}/phone-login`, { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } });
      expect(get.status).toBe(405);
    });

    it("rate-limits guessing on one number", async () => {
      const user = await createUser();
      const statuses: number[] = [];
      for (let i = 0; i < 11; i += 1) {
        statuses.push((await phoneLogin({ phone: user.phone, password: `guess-${i}-abc1` })).status);
      }
      expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
      expect(statuses[10]).toBe(429);
      // Even the right password is refused while the number is locked.
      expect((await phoneLogin({ phone: user.phone, password: user.password })).status).toBe(429);
    });
  });
});
