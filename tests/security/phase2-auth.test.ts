/**
 * Phase 2: mobile number authentication on Supabase Auth's phone provider.
 * Runs against the LOCAL Supabase stack (supabase/config.toml):
 *   - reserved test numbers +91 90000 00001…09 always get the code 123456 and never reach the hook,
 *   - any other number goes through the Send SMS hook (Edge Function `send-sms`), which has no
 *     Fast2SMS key locally and therefore refuses to send.
 *
 *   bash scripts/test-security-local.sh tests/security/phase2-auth.test.ts
 */
import { describe, it, expect, beforeAll } from "vitest";
import { createHmac, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { anon, service, createUser, enabled, testPhone } from "./helpers";

const FUNCTIONS = process.env.SUPABASE_TEST_FUNCTIONS_URL || "";
const ready = enabled && Boolean(FUNCTIONS);

const CONFIG = readFileSync(resolve(__dirname, "../../supabase/config.toml"), "utf8");
const PROJECT_ID = /^project_id = "([^"]+)"/m.exec(CONFIG)?.[1] ?? "";
/** Local-only hook secret from config.toml (the hosted project has its own). */
const HOOK_SECRET = /^secrets = "(v1,whsec_[^"]+)"/m.exec(CONFIG)?.[1] ?? "";

const TEST_CODE = "123456";
const strongPassword = () => `Pw-${randomUUID().slice(0, 10)}9`;

/** Reserved test number n (1-9), with any account that holds it removed first. */
async function freshTestNumber(n: number): Promise<string> {
  const stored = `9190000000${String(n).padStart(2, "0")}`; // 919000000001 … 919000000009
  await deleteUsersWithPhone(stored);
  return `+${stored}`;
}

async function deleteUsersWithPhone(stored: string) {
  const { data, error } = await service().auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  for (const u of data.users.filter((x) => x.phone === stored)) {
    await service().auth.admin.deleteUser(u.id);
  }
}

/** Creates a verified phone account directly (as an earlier sign-up would have). */
async function phoneAccount(e164: string, password: string) {
  const { data, error } = await service().auth.admin.createUser({
    phone: e164.replace(/^\+/, ""),
    password,
    phone_confirm: true,
    user_metadata: { full_name: "Phone Test" },
  });
  if (error || !data.user) throw error || new Error("createUser failed");
  return data.user.id;
}

/** Calls the send-sms hook the way Supabase Auth does (Standard Webhooks signature). */
async function callHook(body: unknown, { sign = true, method = "POST" } = {}) {
  const payload = JSON.stringify(body);
  const id = `msg_${randomUUID()}`;
  const ts = Math.floor(Date.now() / 1000).toString();
  const key = Buffer.from(HOOK_SECRET.replace(/^v1,whsec_/, ""), "base64");
  const sig = createHmac("sha256", key).update(`${id}.${ts}.${payload}`).digest("base64");
  const res = await fetch(`${FUNCTIONS}/send-sms`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "webhook-id": id,
      "webhook-timestamp": ts,
      "webhook-signature": sign ? `v1,${sig}` : "v1,bm90LWEtc2lnbmF0dXJl",
    },
    body: method === "POST" ? payload : undefined,
  });
  return { status: res.status, json: (await res.json().catch(() => ({}))) as { error?: { http_code?: number; message?: string } } };
}

describe.skipIf(!ready)("phase 2 — mobile number auth (Supabase phone provider + send-sms hook)", () => {
  beforeAll(() => {
    expect(PROJECT_ID).not.toBe("");
    expect(HOOK_SECRET).not.toBe("");
  });

  describe("old OTP and lookup surface is gone", () => {
    it.each([
      ["auth_otp_create", { _phone: "9876543210", _purpose: "login", _code_hash: "x" }],
      ["auth_otp_consume", { _phone: "9876543210", _purpose: "login", _code_hash: "x" }],
      ["verify_otp_code", { _phone: "9876543210", _code: "123456" }],
      ["record_otp_verification", { _phone: "9876543210" }],
      ["reset_user_password_by_identifier", { _identifier: "9876543210", _new_password: "x" }],
      ["purge_test_launch_data", {}],
      ["auth_find_accounts_by_phone", { _phone: "9876543210" }],
    ])("%s cannot be called", async (fn, args) => {
      const { error } = await anon().rpc(fn as never, args as never);
      expect(error).not.toBeNull();
    });

    it("the SMS rate limiter is server-only", async () => {
      const user = await createUser();
      for (const client of [anon(), user.client]) {
        expect(
          (await client.rpc("auth_rate_limit_hit" as never, { _bucket: "sms:all", _window_seconds: 60, _max: 1 } as never)).error,
        ).not.toBeNull();
        expect((await client.from("auth_rate_events" as never).select("*")).error).not.toBeNull();
      }
    });

    it("users cannot add a verified phone for themselves", async () => {
      const user = await createUser();
      const { error } = await user.client.from("verified_phones").insert({ user_id: user.id, phone: testPhone(), kind: "primary" });
      expect(error).not.toBeNull();
    });
  });

  describe("sign-up", () => {
    it("needs the SMS code, and never grants admin from sign-up metadata", async () => {
      const phone = await freshTestNumber(1);
      const password = strongPassword();
      const client = anon();
      const { data, error } = await client.auth.signUp({
        phone,
        password,
        options: { data: { full_name: "Mallory", role: "admin", avatar_url: "http://evil.example/x.png" } },
      });
      expect(error).toBeNull();
      expect(data.session).toBeNull(); // the number must be verified first

      // Not verified yet: password sign-in is refused.
      const early = await anon().auth.signInWithPassword({ phone, password });
      expect(early.error?.code).toBe("phone_not_confirmed");

      expect((await client.auth.verifyOtp({ phone, token: "000000", type: "sms" })).error).not.toBeNull();
      const verified = await client.auth.verifyOtp({ phone, token: TEST_CODE, type: "sms" });
      expect(verified.error).toBeNull();
      expect(verified.data.session).not.toBeNull();

      const uid = verified.data.user!.id;
      const { data: roles } = await service().from("user_roles").select("role").eq("user_id", uid);
      expect((roles || []).map((r) => r.role)).toEqual(["homeowner"]);
      const { data: profile } = await service().from("profiles").select("phone, full_name, avatar_url").eq("id", uid).single();
      expect(profile?.phone).toBe(phone.slice(-10));
      expect(profile?.full_name).toBe("Mallory");
      expect(profile?.avatar_url || "").toBe(""); // http:// avatars are dropped
      expect((await client.rpc("is_admin" as never)).data).toBe(false);
    });

    it("creates a contractor profile for professional sign-ups", async () => {
      const phone = await freshTestNumber(2);
      const client = anon();
      await client.auth.signUp({ phone, password: strongPassword(), options: { data: { full_name: "Ravi Builders", role: "contractor" } } });
      const { data } = await client.auth.verifyOtp({ phone, token: TEST_CODE, type: "sms" });
      const uid = data.user!.id;
      const { data: roles } = await service().from("user_roles").select("role").eq("user_id", uid);
      expect((roles || []).map((r) => r.role)).toEqual(["contractor"]);
      const { data: cp } = await service().from("contractor_profiles").select("id").eq("user_id", uid);
      expect(cp?.length).toBe(1);
    });

    it("does not reveal or take over a registered number", async () => {
      const phone = await freshTestNumber(4);
      const password = strongPassword();
      await phoneAccount(phone, password);
      const { data, error } = await anon().auth.signUp({ phone, password: strongPassword() });
      expect(error).toBeNull();
      expect(data.session).toBeNull();
      // The owner's password still works.
      expect((await anon().auth.signInWithPassword({ phone, password })).error).toBeNull();
    });

    it("rejects weak passwords", async () => {
      const phone = await freshTestNumber(5);
      const { error } = await anon().auth.signUp({ phone, password: "abcdefgh" });
      expect(error).not.toBeNull();
    });
  });

  describe("mobile + password sign-in", () => {
    it("signs in and gives one answer for a wrong password and an unknown number", async () => {
      const phone = await freshTestNumber(3);
      const unknown = await freshTestNumber(6);
      const password = strongPassword();
      const uid = await phoneAccount(phone, password);

      const ok = await anon().auth.signInWithPassword({ phone, password });
      expect(ok.error).toBeNull();
      expect(ok.data.user?.id).toBe(uid);

      const wrong = await anon().auth.signInWithPassword({ phone, password: "not-the-password-1" });
      const none = await anon().auth.signInWithPassword({ phone: unknown, password: "not-the-password-1" });
      expect(wrong.error?.code).toBe("invalid_credentials");
      expect(none.error?.code).toBe("invalid_credentials");
      expect(wrong.error?.message).toBe(none.error?.message);
    });

    it("does not let a phone typed into a profile become a login", async () => {
      const email = `victim-${randomUUID().slice(0, 8)}@example.com`;
      const password = strongPassword();
      const phone = testPhone();
      const { data } = await service().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { phone } });
      await service().from("profiles").update({ phone }).eq("id", data.user!.id);
      const res = await anon().auth.signInWithPassword({ phone: `+91${phone}`, password });
      expect(res.error).not.toBeNull();
    });
  });

  describe("forgot password", () => {
    it("resets the password with an SMS code", async () => {
      const phone = await freshTestNumber(3);
      const oldPassword = strongPassword();
      await phoneAccount(phone, oldPassword);

      const client = anon();
      expect((await client.auth.signInWithOtp({ phone, options: { shouldCreateUser: false } })).error).toBeNull();
      // A second request inside 60 seconds is refused (Supabase's per-number limit).
      const again = await anon().auth.signInWithOtp({ phone, options: { shouldCreateUser: false } });
      expect(again.error?.code).toBe("over_sms_send_rate_limit");

      expect((await client.auth.verifyOtp({ phone, token: TEST_CODE, type: "sms" })).error).toBeNull();
      const newPassword = strongPassword();
      expect((await client.auth.updateUser({ password: newPassword })).error).toBeNull();
      expect((await anon().auth.signInWithPassword({ phone, password: oldPassword })).error).not.toBeNull();
      expect((await anon().auth.signInWithPassword({ phone, password: newPassword })).error).toBeNull();
    });

    it("never creates an account from a code request", async () => {
      const phone = await freshTestNumber(6);
      const { error } = await anon().auth.signInWithOtp({ phone, options: { shouldCreateUser: false } });
      expect(error).not.toBeNull(); // the app shows "if an account exists…" either way
      const { data } = await service().auth.admin.listUsers({ perPage: 1000 });
      expect(data.users.some((u) => u.phone === phone.slice(1))).toBe(false);
    });
  });

  describe("legacy accounts (old <phone>@screww.in sign-up)", () => {
    it("get their verified number as the sign-in phone, keeping their password", async () => {
      // Exactly what the old SMS sign-up stored: an undeliverable email plus a verified_phones row.
      const user = { phone: testPhone(), password: strongPassword() };
      const { data: created, error: createErr } = await service().auth.admin.createUser({
        email: `${user.phone}@screww.in`,
        password: user.password,
        email_confirm: true,
        user_metadata: { full_name: "Legacy User", phone: user.phone },
      });
      expect(createErr).toBeNull();
      const legacyId = created.user!.id;
      expect((await service().from("verified_phones").upsert({ user_id: legacyId, phone: user.phone, kind: "primary" })).error).toBeNull();
      // Re-apply the (idempotent) phone_auth migration, as `db push` does in production.
      const sql = readFileSync(resolve(__dirname, "../../supabase/migrations/20261214000000_phone_auth.sql"), "utf8");
      execFileSync(
        "docker",
        ["exec", "-i", `supabase_db_${PROJECT_ID}`, "psql", "-U", "postgres", "-d", "postgres", "-q", "-v", "ON_ERROR_STOP=1"],
        { input: sql, stdio: ["pipe", "ignore", "pipe"] },
      );

      const res = await anon().auth.signInWithPassword({ phone: `+91${user.phone}`, password: user.password });
      expect(res.error).toBeNull();
      expect(res.data.user?.id).toBe(legacyId);
      expect(res.data.user?.phone).toBe(`91${user.phone}`);
    });
  });

  describe("send-sms hook", () => {
    it("refuses requests that are not signed by Supabase Auth", async () => {
      const res = await callHook({ user: { phone: "+919876543210" }, sms: { otp: "123456" } }, { sign: false });
      expect(res.status).toBe(401);
      expect((await callHook({}, { method: "GET" })).status).toBe(405);
    });

    it("refuses non-Indian numbers with a message the app can show", async () => {
      const res = await callHook({ user: { phone: "+14155550123" }, sms: { otp: "123456" } });
      expect(res.status).toBe(200); // hook errors are reported in the body
      expect(res.json.error?.http_code).toBe(400);
      expect(res.json.error?.message).toMatch(/Indian mobile number/);
    });

    // Never sign up a random Indian number here: with a Fast2SMS key in supabase/functions/.env the
    // local stack sends real SMS. A foreign number is always refused before anything is sent.
    it("a refused SMS fails the sign-up with the hook's message and leaves no account behind", async () => {
      const phone = "+14155550123";
      const { error } = await anon().auth.signUp({ phone, password: strongPassword() });
      expect(error?.message).toBe("Please use an Indian mobile number (+91).");
      const { data } = await service().auth.admin.listUsers({ perPage: 1000 });
      expect(data.users.some((u) => u.phone === phone.slice(1))).toBe(false);
    });
  });
});
